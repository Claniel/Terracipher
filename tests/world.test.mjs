import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { encode } from "../docs/codec.js";
import { layout, commands, datapackFiles, slug, zip, crc32, facingFor } from "../docs/world.js";
import { toArrows as toArrowsOf } from "../docs/codec.js";

test("layout keeps words whole and puts a gap between them", async () => {
  const words = await encode("ab cd");
  const cells = layout(words);
  assert.equal(cells.length, 14);
  assert.deepEqual(cells.filter((c) => c.key).map((c) => c.col), [0, 8]);
  assert.ok(cells.every((c) => c.row === 0));
  const wrapped = layout(await encode("abcd efgh"), 16);
  assert.deepEqual([...new Set(wrapped.map((c) => c.row))], [0, 2]);
});

test("commands point every key the way the player reads", async () => {
  const words = await encode("a");
  // Looking east: the word runs along +x and the key arrow points east, so it faces west.
  assert.deepEqual(commands(words, 1), [
    "setblock ~2 ~-1 ~ minecraft:magenta_glazed_terracotta[facing=west] replace",
    "setblock ~3 ~-1 ~ minecraft:magenta_glazed_terracotta[facing=west] replace",
    "setblock ~4 ~-1 ~ minecraft:magenta_glazed_terracotta[facing=west] replace",
    "setblock ~5 ~-1 ~ minecraft:magenta_glazed_terracotta[facing=west] replace",
  ]);
  assert.equal(facingFor(0), "south");
  // A quarter turn to the right of east is south, so the block faces north.
  const b = await encode("b");
  assert.match(commands(b, 1).at(-1), /facing=north/);
  assert.match(commands(b, 0)[0], /^setblock ~ ~-1 ~-2 /);
});

test("function names are safe", () => {
  assert.equal(slug("Meet me @ the OLD oak!"), "meet_me_the_old_oak");
  assert.equal(slug("Здравей"), "message");
  assert.equal(slug("x".repeat(40)).length, 24);
});

test("the data pack has both folder names, all four directions and a valid pack.mcmeta", async () => {
  const words = await encode("Hello there");
  const { name, files } = datapackFiles(words, "Hello there");
  assert.equal(name, "hello_there");
  for (const dir of ["function", "functions"]) {
    assert.ok(files[`data/terracipher/${dir}/hello_there.mcfunction`]);
    for (const way of ["north", "east", "south", "west"]) {
      const f = files[`data/terracipher/${dir}/hello_there/${way}.mcfunction`];
      assert.equal(f.trim().split("\n").filter((l) => l.startsWith("setblock")).length, 1 + 5 * 3 + 1 + 5 * 3);
    }
  }
  const meta = JSON.parse(files["pack.mcmeta"]).pack;
  assert.ok(meta.supported_formats[0] <= meta.pack_format && meta.pack_format <= meta.supported_formats[1]);
  assert.equal(meta.min_format, meta.supported_formats[0]);
  assert.equal(meta.max_format, meta.supported_formats[1]);
});

test("a data pack made with a password does not contain the text", async () => {
  const words = await encode("the loot is under the bed", "pw");
  const { name, files } = datapackFiles(words, "the loot is under the bed", { secret: true });
  assert.equal(name, "secret_message");
  const all = Object.keys(files).join(" ") + Object.values(files).join(" ");
  for (const w of ["LOOT", "loot", "UNDER", "under", "BED", "bed"]) assert.ok(!all.includes(w), `found ${w}`);
});

test("crc32 matches the standard check value", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("the zip opens with a normal unzip tool and is the same every time", async () => {
  const { files } = datapackFiles(await encode("hi"), "hi");
  const a = zip(files);
  assert.deepEqual(a, zip(files));
  const dir = mkdtempSync(join(tmpdir(), "tc-"));
  writeFileSync(join(dir, "p.zip"), a);
  const py = `import zipfile,sys,json\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps(sorted(z.namelist())))\nprint(z.read("pack.mcmeta").decode())`;
  const out = execFileSync("python3", ["-I", "-c", py, join(dir, "p.zip")]).toString().split("\n");
  assert.deepEqual(JSON.parse(out[0]).sort(), Object.keys(files).sort());
  assert.equal(out.slice(1).join("\n").trim(), files["pack.mcmeta"].trim());
  assert.ok(readFileSync(join(dir, "p.zip")).length > 100);
});

test("the command line writes, reads and makes data packs", async () => {
  const cli = join(process.cwd(), "bin/terracipher.mjs");
  const run = (...a) => execFileSync(process.execPath, [cli, ...a]).toString().trim();
  const arrows = run("gg ez");
  assert.equal(arrows, toArrowsOf(await encode("gg ez")));
  assert.equal(run("--decode", arrows), "GG EZ");
  const locked = run("--password", "pw", "gg ez");
  assert.notEqual(locked, arrows);
  assert.equal(run("--decode", locked, "--password", "pw"), "GG EZ");
  const dir = mkdtempSync(join(tmpdir(), "tc-cli-"));
  const msg = run("--datapack", "hi there", "--out", join(dir, "x.zip"));
  assert.match(msg, /function terracipher:hi_there/);
  assert.equal(readFileSync(join(dir, "x.zip")).readUInt32LE(0), 0x04034b50);
});
