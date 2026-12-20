// Putting Terracipher words into a Minecraft world: layout, commands and a ready data pack.

/** Directions on the ground, clockwise: 0 north, 1 east, 2 south, 3 west. */
const STEP = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const FACING = ["north", "east", "south", "west"];

// Magenta glazed terracotta has an arrow on it. The arrow points away from the
// "facing" state (checked in the game), so to point it in direction d the block faces d + 2.
export const ARROW_BLOCK = "minecraft:magenta_glazed_terracotta";
export const facingFor = (direction) => FACING[(direction + 2) % 4];

/**
 * Where each block goes, in "page" coordinates: col runs the way you read, row is the line.
 * Words never break across lines; lines are at most `width` blocks long.
 */
export function layout(words, width = 32) {
  const cells = [];
  let row = 0;
  let col = 0;
  for (const word of words) {
    const len = word.turns.length;
    if (col > 0 && col + len > width) {
      row += 2; // a free line between lines, so words above and below don't touch
      col = 0;
    }
    word.turns.forEach((turn, i) => cells.push({ col: col + i, row, turn, key: i === 0 }));
    col += len + 1;
  }
  return cells;
}

/** A short name for the function, from the message. */
export function slug(text) {
  const s = String(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24)
    .replace(/_+$/g, "");
  return s || "message";
}

/**
 * setblock commands that write the words on the floor, starting two blocks in front of
 * the player and reading the way they look. One list per way the player can be looking.
 */
export function commands(words, readDir, block = ARROW_BLOCK, width = 32) {
  const [fx, fz] = STEP[readDir];
  const [rx, rz] = STEP[(readDir + 1) % 4]; // next line: to the right of the reading direction
  return layout(words, width).map(({ col, row, turn }) => {
    const along = col + 2;
    const x = fx * along + rx * row;
    const z = fz * along + rz * row;
    return `setblock ~${x || ""} ~-1 ~${z || ""} ${block}[facing=${facingFor((readDir + turn) % 4)}] replace`;
  });
}

/**
 * Files of a data pack that writes the message with /function terracipher:<name>.
 * With `secret` (a password was used) the plain text is left out of the pack completely.
 */
export function datapackFiles(words, text, { block = ARROW_BLOCK, secret = false } = {}) {
  const name = secret ? "secret_message" : slug(text);
  const ways = [
    ["north", 0, ["135..180", "-180..-135"]],
    ["east", 1, ["-135..-45"]],
    ["south", 2, ["-45..45"]],
    ["west", 3, ["45..135"]],
  ];
  const files = {};
  const plain = secret ? "a secret message" : words.map((w) => w.text).join(" ");
  const fn = (path, lines) => {
    // "function" is the folder name since 1.21, "functions" before that.
    for (const dir of ["function", "functions"]) files[`data/terracipher/${dir}/${path}.mcfunction`] = lines.join("\n") + "\n";
  };
  const main = [`# Writes "${plain}" in Terracipher on the ground in front of you.`];
  // Only the first matching way runs, so a look exactly between two ways writes once.
  main.push("scoreboard objectives add terracipher dummy");
  main.push("scoreboard players set #done terracipher 0");
  for (const [way, , ranges] of ways) {
    for (const r of ranges) {
      main.push(
        `execute if score #done terracipher matches 0 if entity @s[y_rotation=${r}] align xyz run function terracipher:${name}/${way}`,
      );
    }
  }
  main.push(`execute if score #done terracipher matches 0 run tellraw @s {"text":"Terracipher: run this as a player, with /function terracipher:${name}","color":"red"}`);
  const shown = plain.replace(/["\\]/g, "\\$&");
  main.push(`execute if score #done terracipher matches 1 run tellraw @s [{"text":"Terracipher: wrote ","color":"light_purple"},{"text":"${shown}","obfuscated":${!secret}}]`);
  fn(name, main);
  for (const [way, dir] of ways) {
    fn(`${name}/${way}`, [...commands(words, dir, block), "scoreboard players set #done terracipher 1"]);
  }
  files["pack.mcmeta"] =
    JSON.stringify(
      {
        pack: {
          description: [{ text: "Terracipher", color: "light_purple", bold: true }, { text: ` /function terracipher:${name}`, color: "gray" }],
          // Old versions read pack_format and supported_formats, new ones min_format and max_format.
          pack_format: 48,
          supported_formats: [4, 999],
          min_format: 4,
          max_format: 999,
        },
      },
      null,
      2,
    ) + "\n";
  return { name, files };
}

// --- a small, dependency free zip writer (stored, not compressed: the files are tiny) ---

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Builds a zip file (Uint8Array) from { path: string | Uint8Array }. Same input, same bytes. */
export function zip(files) {
  const enc = new TextEncoder();
  const entries = Object.keys(files)
    .sort()
    .map((path) => {
      const data = typeof files[path] === "string" ? enc.encode(files[path]) : files[path];
      return { name: enc.encode(path), data, crc: crc32(data) };
    });
  const DOS_TIME = 0;
  const DOS_DATE = ((2020 - 1980) << 9) | (1 << 5) | 1; // 2020-01-01
  const parts = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // names are UTF-8
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, DOS_TIME, true);
    local.setUint16(12, DOS_DATE, true);
    local.setUint32(14, e.crc, true);
    local.setUint32(18, e.data.length, true);
    local.setUint32(22, e.data.length, true);
    local.setUint16(26, e.name.length, true);
    parts.push(new Uint8Array(local.buffer), e.name, e.data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, DOS_TIME, true);
    cd.setUint16(14, DOS_DATE, true);
    cd.setUint32(16, e.crc, true);
    cd.setUint32(20, e.data.length, true);
    cd.setUint32(24, e.data.length, true);
    cd.setUint16(28, e.name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), e.name);
    offset += 30 + e.name.length + e.data.length;
  }
  const cdSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
