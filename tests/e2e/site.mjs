// Browser test of the site in Chromium, Firefox and WebKit.
// Needs the "playwright" package and its browsers, for example inside the
// mcr.microsoft.com/playwright image:  node tests/e2e/site.mjs [chromium,firefox,webkit]
import { chromium, firefox, webkit } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { encode, toArrows, letterTurns } from "../../docs/codec.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../docs");
const OUT = process.env.SHOTS || "";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const server = http
  .createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(req.url.split(/[?#]/)[0]) === "/" ? "index.html" : req.url.split(/[?#]/)[0]);
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(fs.readFileSync(file));
  })
  .listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const URL0 = `http://127.0.0.1:${server.address().port}/`;

const engines = { chromium, firefox, webkit };
const wanted = (process.argv[2] || "chromium,firefox,webkit").split(",");
let failed = false;

for (const name of wanted) {
  const browser = await engines[name].launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  if (name === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const step = async (title, fn) => {
    try {
      await fn();
      console.log(`  ok  ${name}: ${title}`);
    } catch (e) {
      failed = true;
      console.log(`  FAIL ${name}: ${title}\n      ${String(e.message).split("\n").join("\n      ")}`);
    }
  };

  await page.goto(URL0);
  await page.waitForSelector("#tiles .tile");

  await step("the example message turns into blocks and arrows", async () => {
    const want = await encode("Meet me at spawn");
    assert.equal(await page.textContent("#arrows"), toArrows(want));
    assert.equal(await page.locator("#tiles .word").count(), 4);
    assert.equal(await page.locator("#tiles .tile").count(), want.reduce((n, w) => n + w.turns.length, 0));
    assert.equal(await page.locator("#tiles .tile.key").count(), 4);
  });

  await step("typing updates it, other alphabets are spelled out and emoji reported", async () => {
    await page.fill("#text", "Здравей 😀");
    await page.waitForFunction(() => document.querySelector("#tiles .label")?.textContent === "ZDRAVEY");
    assert.match(await page.textContent("#warn"), /😀/);
    await page.fill("#text", "Hi there");
    await page.waitForFunction(() => document.querySelectorAll("#tiles .word").length === 2);
    assert.equal(await page.textContent("#arrows"), toArrows(await encode("Hi there")));
    assert.equal(await page.isHidden("#warn"), true);
  });

  await step("a password changes the blocks", async () => {
    await page.click(".secret summary");
    await page.fill("#password", "creeper42");
    const want = toArrows(await encode("Hi there", "creeper42"));
    await page.waitForFunction((w) => document.querySelector("#arrows").textContent === w, want);
    assert.notEqual(want, toArrows(await encode("Hi there")));
  });

  await step("the data pack downloads and has no plain text when locked", async () => {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#download")]);
    assert.equal(dl.suggestedFilename(), "terracipher-secret_message.zip");
    const bytes = fs.readFileSync(await dl.path());
    assert.equal(bytes.readUInt32LE(0), 0x04034b50);
    assert.ok(!bytes.toString("latin1").toUpperCase().includes("THERE"));
    await page.fill("#password", "");
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.click("#download")]);
    assert.equal(dl2.suggestedFilename(), "terracipher-hi_there.zip");
    await page.waitForSelector("#toast:not([hidden])");
    assert.match(await page.textContent("#toast"), /function terracipher:hi_there/);
  });

  await step("a shared link opens the blocks in Read and decodes them", async () => {
    const words = await encode("gold at 40");
    const link = `${URL0}#t=${words.map((w) => w.turns.join("")).join("-")}`;
    const p2 = await context.newPage();
    await p2.goto(link);
    await p2.waitForFunction(() => document.querySelector("#decoded").textContent === "GOLD AT 40");
    assert.equal(await p2.isVisible("#read"), true);
    assert.equal(await p2.isVisible("#write"), false);
    // Pasting another link into the same tab works too.
    const other = await encode("hi");
    await p2.goto(`${URL0}#t=${other.map((w) => w.turns.join("")).join("-")}`);
    await p2.waitForFunction(() => document.querySelector("#decoded").textContent === "HI");
    await p2.close();
  });

  await step("Read: pasted emoji arrows and tapping blocks both decode", async () => {
    await page.click('.tab[data-tab="read"]');
    const emoji = toArrows(await encode("gg ez")).replaceAll("→", "➡️").replaceAll("↓", "⬇️").replaceAll("←", "⬅️").replaceAll("↑", "⬆️");
    await page.fill("#arrowsIn", emoji);
    await page.waitForFunction(() => document.querySelector("#decoded").textContent === "GG EZ");
    // Clear leaves a key and one letter, A (0 0 0). Turning its last block once makes B.
    await page.click("#clearPad");
    await page.waitForFunction(() => document.querySelector("#decoded").textContent === "A");
    await page.locator("#pad .tile").nth(3).click();
    await page.waitForFunction(() => document.querySelector("#decoded").textContent === "B");
    assert.equal(await page.inputValue("#arrowsIn"), "→→→↓");
    await page.click("#addLetter");
    await page.waitForFunction(() => document.querySelector("#decoded").textContent === "BA");
    await page.click("#addWord");
    await page.waitForFunction(() => document.querySelector("#decoded").textContent === "BA A");
  });

  await step("Learn: the table has all 64 symbols with their arrows", async () => {
    await page.click('.tab[data-tab="learn"]');
    await page.click("#toggleTable");
    assert.equal(await page.locator("#table .cell").count(), 64);
    const h = page.locator("#table .cell", { hasText: "H" }).first();
    assert.equal(await h.locator("span").textContent(), "→↓↑");
  });

  await step("Practice: reading a word right gives a point", async () => {
    const before = Number(await page.textContent("#score"));
    const turns = await page.$$eval("#quiz .tile", (ts) => ts.map((t) => Number(t.dataset.dir)));
    const { decode } = await import("../../docs/codec.js");
    const answer = await decode([turns]);
    await page.fill("#quiz input", answer.toLowerCase());
    await page.click("#quiz .answer .btn");
    await page.waitForFunction((b) => Number(document.querySelector("#score").textContent) === b + 1, before);
  });

  await step("Practice: writing a word by tapping blocks", async () => {
    await page.click('.mode[data-mode="write"]');
    const ask = await page.textContent("#quiz .ask");
    const word = ask.match(/^Write (\S+)\./)[1];
    const want = (await encode(word))[0].turns;
    const tiles = page.locator("#quiz button.tile");
    for (let i = 1; i < want.length; i++) {
      for (let k = 0; k < want[i]; k++) await tiles.nth(i - 1).click();
    }
    await page.click("#quiz .answer .btn:not(.ghost)");
    await page.waitForFunction(() => /Perfect/.test(document.querySelector("#quiz .feedback").textContent));
  });

  await step("the score is kept after a reload", async () => {
    const score = await page.textContent("#score");
    await page.reload();
    await page.waitForSelector("#tiles .tile");
    assert.equal(await page.textContent("#score"), score);
  });

  await step("lesson 3 example shows H as → ↓ ↑", async () => {
    await page.click('.tab[data-tab="learn"]');
    const dirs = await page.$$eval('[data-word="H"] .tile', (ts) => ts.map((t) => Number(t.dataset.dir)));
    assert.deepEqual(dirs, [0, ...letterTurns("H")]);
  });

  await step("no errors in the console", async () => assert.deepEqual(errors, []));

  // Screenshots last: WebKit reports the style Playwright injects for them as a CSP warning.
  if (OUT) {
    await page.click('.tab[data-tab="write"]');
    await page.fill("#text", "Meet me at spawn");
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `${name}-write.png`), fullPage: true });
    await page.click('.tab[data-tab="learn"]');
    await page.screenshot({ path: path.join(OUT, `${name}-learn.png`), fullPage: true });
  }
  await browser.close();
}
server.close();
process.exit(failed ? 1 : 0);
