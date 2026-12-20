// Terracipher: a secret language written with the way blocks are turned.
//
// Every word starts with a KEY block whose arrow points the way you read.
// Each letter is the next three blocks. What counts is how far each block is turned
// compared with the key, clockwise when you look down on it:
//
//   0 = same way as the key   1 = a quarter turn right   2 = turned around   3 = a quarter turn left
//
// The first block of a letter picks the row of the table below, the second picks a group
// of four, the third picks the letter inside that group. So A is 0 0 0, B is 0 0 1, E is 0 1 0.
// Words are separated by a gap (an empty spot or any other block).

export const ROWS = [
  "ABCDEFGHIJKLMNOP",
  "QRSTUVWXYZ.,!?'-",
  "0123456789:;()\"/",
  "&+=@#*%$<>_~^[]|",
];

export const ALPHABET = ROWS.join("");

const INDEX = new Map([...ALPHABET].map((ch, i) => [ch, i]));

// On the page a word reads left to right, so the key points right (→) and turning
// clockwise goes → ↓ ← ↑. The text form is just a picture of the blocks.
export const ARROWS = ["→", "↓", "←", "↑"];

const ARROW_IN = new Map([
  ["→", 0], ["➡", 0], ["➜", 0],
  ["↓", 1], ["⬇", 1],
  ["←", 2], ["⬅", 2],
  ["↑", 3], ["⬆", 3],
]);

// Letters that are not in the table, written with ones that are.
const SPELLING = {
  "А": "A", "Б": "B", "В": "V", "Г": "G", "Д": "D", "Е": "E", "Ё": "YO", "Ж": "ZH", "З": "Z",
  "И": "I", "Й": "Y", "К": "K", "Л": "L", "М": "M", "Н": "N", "О": "O", "П": "P", "Р": "R",
  "С": "S", "Т": "T", "У": "U", "Ф": "F", "Х": "H", "Ц": "TS", "Ч": "CH", "Ш": "SH", "Щ": "SHT",
  "Ъ": "A", "Ы": "Y", "Ь": "Y", "Э": "E", "Ю": "YU", "Я": "YA", "Є": "YE", "І": "I", "Ї": "YI",
  "Ґ": "G", "Æ": "AE", "Œ": "OE", "Ø": "O", "Ł": "L", "Đ": "D", "Þ": "TH",
  "‘": "'", "’": "'", "“": "\"", "”": "\"", "–": "-", "—": "-", "…": "...", "♥": "<3",
};

/** Makes text writable: upper case, accents removed, other alphabets spelled in Latin letters. */
export function normalize(text) {
  let out = "";
  for (const ch of String(text).toUpperCase()) {
    if (INDEX.has(ch) || /\s/.test(ch)) {
      out += ch;
      continue;
    }
    if (SPELLING[ch] !== undefined) {
      out += SPELLING[ch];
      continue;
    }
    const plain = ch.normalize("NFD").replace(/\p{M}/gu, "");
    out += [...plain].every((c) => INDEX.has(c)) && plain ? plain : "";
  }
  return out.replace(/\s+/g, " ").trim();
}

/** Characters of `text` that cannot be written, even after normalizing. */
export function unsupported(text) {
  const bad = new Set();
  for (const ch of String(text)) {
    if (/\s/.test(ch)) continue;
    if (!normalize(ch)) bad.add(ch);
  }
  return [...bad];
}

/** The three turns of one character. */
export function letterTurns(ch) {
  const i = INDEX.get(ch);
  if (i === undefined) throw new Error(`"${ch}" is not in the Terracipher table`);
  return [i >> 4, (i >> 2) & 3, i & 3];
}

export function turnsLetter(a, b, c) {
  for (const t of [a, b, c]) {
    if (!Number.isInteger(t) || t < 0 || t > 3) throw new Error("A turn is 0, 1, 2 or 3");
  }
  return ALPHABET[a * 16 + b * 4 + c];
}

/**
 * Turns added on top of each letter block when a password is used, so the same
 * word looks different and only people who know the password can read it.
 * This is a game, not real encryption.
 */
export async function passwordTurns(password, count) {
  if (!password) return new Array(count).fill(0);
  const out = [];
  let block = 0;
  const enc = new TextEncoder();
  while (out.length < count) {
    const data = enc.encode(`terracipher:${block}:${password}`);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    for (const byte of hash) {
      for (let k = 0; k < 4 && out.length < count; k++) out.push((byte >> (k * 2)) & 3);
    }
    block++;
  }
  return out;
}

/**
 * Text to words of blocks. Each word is { text, turns } where turns[0] is the key (always 0)
 * and the rest are the letter blocks, 3 per letter, already shifted by the password if any.
 */
export async function encode(text, password = "") {
  const words = normalize(text).split(" ").filter(Boolean);
  const total = words.reduce((n, w) => n + [...w].length * 3, 0);
  const extra = await passwordTurns(password, total);
  let k = 0;
  return words.map((word) => {
    const turns = [0];
    for (const ch of word) {
      for (const t of letterTurns(ch)) turns.push((t + extra[k++]) % 4);
    }
    return { text: word, turns };
  });
}

/**
 * Words of blocks back to text. Each word is a list of absolute directions
 * (0..3 clockwise, any starting point); the first one is the key.
 */
export async function decode(words, password = "") {
  const rel = words.map((w) => {
    if (w.length < 4 || (w.length - 1) % 3 !== 0) {
      throw new Error("A word is one key block and then 3 blocks for each letter");
    }
    return w.slice(1).map((d) => (((d - w[0]) % 4) + 4) % 4);
  });
  const total = rel.reduce((n, r) => n + r.length, 0);
  const extra = await passwordTurns(password, total);
  let k = 0;
  return rel
    .map((r) => {
      let word = "";
      for (let i = 0; i < r.length; i += 3) {
        const t = r.slice(i, i + 3).map((x) => ((x - extra[k++]) % 4 + 4) % 4);
        word += turnsLetter(t[0], t[1], t[2]);
      }
      return word;
    })
    .join(" ");
}

/** Arrow text, like you would paste in a chat: one group of arrows per word, key included. */
export function toArrows(words) {
  return words.map((w) => w.turns.map((t) => ARROWS[t]).join("")).join(" ");
}

/** Reads arrow text back into words of directions. Anything that is not an arrow separates words. */
export function fromArrows(text) {
  const words = [];
  let current = [];
  for (const ch of String(text).replace(/\uFE0F/g, "")) {
    const d = ARROW_IN.get(ch);
    if (d === undefined) {
      if (current.length) words.push(current);
      current = [];
    } else {
      current.push(d);
    }
  }
  if (current.length) words.push(current);
  return words;
}
