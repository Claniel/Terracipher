#!/usr/bin/env node
// Terracipher from the terminal.
//   terracipher "meet me at spawn"              arrows to paste in a chat
//   terracipher --decode "→→↓↑→←→ →→←↓"          back to text
//   terracipher --datapack "meet me at spawn"    a data pack zip that builds it in Minecraft
// Add --password <secret> to lock or unlock a message.
import { writeFileSync } from "node:fs";
import { encode, decode, fromArrows, toArrows, unsupported } from "../docs/codec.js";
import { datapackFiles, zip } from "../docs/world.js";

const args = process.argv.slice(2);
const take = (flag) => {
  const i = args.indexOf(flag);
  if (i < 0) return undefined;
  const [, value] = args.splice(i, 2);
  return value ?? "";
};
const flag = (name) => {
  const i = args.indexOf(name);
  if (i >= 0) args.splice(i, 1);
  return i >= 0;
};

const password = take("--password") || "";
const out = take("--out");
const wantDecode = flag("--decode");
const wantPack = flag("--datapack");
const help = flag("--help") || flag("-h");
const text = args.join(" ");

if (help || !text) {
  console.log(`Terracipher: a secret language made of turned Minecraft blocks.

  terracipher "meet me at spawn"             print it as arrows
  terracipher --decode "→→↓↑→←→ →→←↓"         read arrows back
  terracipher --datapack "meet me at spawn"  make a data pack that builds it
  --password <secret>                        lock or unlock with a password
  --out <file.zip>                           where to save the data pack

Learn it: https://claniel.github.io/Terracipher/`);
  process.exit(text || help ? 0 : 2);
}

try {
  if (wantDecode) {
    console.log(await decode(fromArrows(text), password));
  } else {
    const bad = unsupported(text);
    if (bad.length) console.error(`Skipped, not in the table: ${bad.join(" ")}`);
    const words = await encode(text, password);
    if (!words.length) throw new Error("Nothing to write");
    if (wantPack) {
      const { name, files } = datapackFiles(words, text, { secret: Boolean(password) });
      const file = out || `terracipher-${name}.zip`;
      writeFileSync(file, zip(files));
      console.log(`Saved ${file}. Put it in your world's datapacks folder, run /reload, then /function terracipher:${name}`);
    } else {
      console.log(toArrows(words));
    }
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
