#!/usr/bin/env node
// Makes the same data pack as the site, from the command line.
//   node tools/datapack.mjs "Meet me at spawn" [--password secret] [--out dir]
// Prints the zip path, the function name and the turns of each word (used by the game test).
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { encode } from "../docs/codec.js";
import { datapackFiles, zip } from "../docs/world.js";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args.splice(i, 2)[1];
};
const password = opt("--password", "");
const out = opt("--out", ".");
const text = args.join(" ");
if (!text) {
  console.error('usage: node tools/datapack.mjs "your message" [--password secret] [--out dir]');
  process.exit(2);
}
const words = await encode(text, password);
const { name, files } = datapackFiles(words, text);
mkdirSync(out, { recursive: true });
const file = join(out, `terracipher-${name}.zip`);
writeFileSync(file, zip(files));
console.log(`TC_DATAPACK=${file}`);
console.log(`TC_FUNCTION=${name}`);
console.log(`TC_TURNS=${words.map((w) => w.turns.map((t) => (t - w.turns[0] + 4) % 4).join("")).join(" ")}`);
