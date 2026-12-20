import { test } from "node:test";
import assert from "node:assert/strict";

import {
  ALPHABET, ROWS, normalize, unsupported, letterTurns, turnsLetter,
  encode, decode, toArrows, fromArrows, passwordTurns,
} from "../docs/codec.js";

test("the table has 64 different symbols in 4 rows of 16", () => {
  assert.equal(ROWS.length, 4);
  for (const r of ROWS) assert.equal([...r].length, 16);
  assert.equal(new Set(ALPHABET).size, 64);
});

test("letters follow the rule: row, group of four, place in the group", () => {
  assert.deepEqual(letterTurns("A"), [0, 0, 0]);
  assert.deepEqual(letterTurns("B"), [0, 0, 1]);
  assert.deepEqual(letterTurns("E"), [0, 1, 0]);
  assert.deepEqual(letterTurns("I"), [0, 2, 0]);
  assert.deepEqual(letterTurns("M"), [0, 3, 0]);
  assert.deepEqual(letterTurns("P"), [0, 3, 3]);
  assert.deepEqual(letterTurns("Q"), [1, 0, 0]);
  assert.deepEqual(letterTurns("Z"), [1, 2, 1]);
  assert.deepEqual(letterTurns("0"), [2, 0, 0]);
  assert.deepEqual(letterTurns("|"), [3, 3, 3]);
  for (const ch of ALPHABET) assert.equal(turnsLetter(...letterTurns(ch)), ch);
  assert.throws(() => letterTurns("a"));
  assert.throws(() => turnsLetter(0, 4, 0));
});

test("normalize writes what it can and drops the rest", () => {
  assert.equal(normalize("  Hello,   world! "), "HELLO, WORLD!");
  assert.equal(normalize("Crème brûlée"), "CREME BRULEE");
  assert.equal(normalize("Здравей, свят"), "ZDRAVEY, SVYAT");
  assert.equal(normalize("Straße"), "STRASSE");
  assert.equal(normalize("a—b ♥"), "A-B <3");
  assert.equal(normalize("日本"), "");
  assert.deepEqual(unsupported("hi 日本 😀"), ["日", "本", "😀"]);
  assert.deepEqual(unsupported("Здравей!"), []);
});

test("a word is a key block and three blocks per letter", async () => {
  const words = await encode("hi there");
  assert.deepEqual(words.map((w) => w.text), ["HI", "THERE"]);
  assert.deepEqual(words[0].turns, [0, 0, 1, 3, 0, 2, 0]);
  assert.equal(words[1].turns.length, 1 + 5 * 3);
  assert.equal(toArrows(words).split(" ")[0], "→→↓↑→←→");
});

test("decoding works from any starting direction, because only the turn from the key counts", async () => {
  const words = await encode("Meet me at the old oak, 7pm!");
  for (let shift = 0; shift < 4; shift++) {
    const turned = words.map((w) => w.turns.map((t) => (t + shift) % 4));
    assert.equal(await decode(turned), "MEET ME AT THE OLD OAK, 7PM!");
  }
});

test("every symbol survives the round trip", async () => {
  const text = ROWS.join(" ");
  assert.equal(await decode((await encode(text)).map((w) => w.turns)), text);
});

test("a password changes the blocks and is needed to read them", async () => {
  const plain = await encode("diamonds under the tree");
  const secret = await encode("diamonds under the tree", "creeper42");
  assert.notDeepEqual(secret.map((w) => w.turns), plain.map((w) => w.turns));
  assert.deepEqual(secret.map((w) => w.turns.length), plain.map((w) => w.turns.length));
  assert.equal(await decode(secret.map((w) => w.turns), "creeper42"), "DIAMONDS UNDER THE TREE");
  assert.notEqual(await decode(secret.map((w) => w.turns), "creeper41"), "DIAMONDS UNDER THE TREE");
  assert.notEqual(await decode(secret.map((w) => w.turns)), "DIAMONDS UNDER THE TREE");
});

test("password turns are stable, so friends get the same blocks", async () => {
  assert.deepEqual(await passwordTurns("x", 10), await passwordTurns("x", 10));
  assert.deepEqual((await passwordTurns("x", 300)).slice(0, 10), await passwordTurns("x", 10));
  assert.deepEqual(await passwordTurns("", 3), [0, 0, 0]);
  const t = await passwordTurns("long enough to test the spread", 4000);
  const counts = [0, 1, 2, 3].map((v) => t.filter((x) => x === v).length);
  for (const c of counts) assert.ok(c > 850 && c < 1150, `uneven turns ${counts}`);
});

test("arrow text can be pasted back, emoji arrows too", async () => {
  const words = await encode("gg ez");
  const text = toArrows(words);
  assert.equal(await decode(fromArrows(text)), "GG EZ");
  const emoji = text.replaceAll("→", "➡️").replaceAll("↓", "⬇️").replaceAll("←", "⬅️").replaceAll("↑", "⬆️");
  assert.equal(await decode(fromArrows(emoji)), "GG EZ");
  assert.equal(await decode(fromArrows(`msg: ${text.replace(" ", " / ")} :)`)), "GG EZ");
});

test("broken words are reported, not guessed", async () => {
  await assert.rejects(() => decode([[0, 1, 2]]));
  await assert.rejects(() => decode([[0, 1, 2, 3, 0]]));
});
