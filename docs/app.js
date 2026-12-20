import { ROWS, ALPHABET, ARROWS, encode, decode, toArrows, fromArrows, unsupported, letterTurns } from "./codec.js";
import { datapackFiles, zip } from "./world.js";

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const DIR_NAMES = ["pointing right", "pointing down", "pointing left", "pointing up"];
const TURN_NAMES = ["same way as the key", "a quarter turn right", "turned around", "a quarter turn left"];

// --- The block: a 16x16 pixel tile with an arrow pointing right, turned with CSS. ---
const px = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const ARROW = [
  [3, 6, 7, 4],
  [9, 3, 1, 10],
  [10, 4, 1, 8],
  [11, 5, 1, 6],
  [12, 6, 1, 4],
  [13, 7, 1, 2],
];
const TILE_SVG =
  `<svg viewBox="0 0 16 16" aria-hidden="true">` +
  px(0, 0, 16, 16, "#6e1d63") +
  px(1, 1, 14, 14, "#bf43ae") +
  px(2, 2, 12, 1, "#dc78d2") + px(2, 13, 12, 1, "#9c3190") + px(2, 3, 1, 10, "#dc78d2") + px(13, 3, 1, 10, "#9c3190") +
  ARROW.map(([x, y, w, h]) => px(x + 1, y + 1, w, h, "#5a1250")).join("") +
  ARROW.map(([x, y, w, h]) => px(x, y, w, h, "#fde3f8")).join("") +
  `</svg>`;

function tile(dir, { key = false, button = false, num, label } = {}) {
  const el = document.createElement(button ? "button" : "span");
  el.className = "tile" + (key ? " key" : "");
  el.innerHTML = TILE_SVG;
  setDir(el, dir);
  if (button) el.type = "button";
  el.setAttribute("role", button ? "button" : "img");
  el.dataset.label = label || (key ? "key block" : "block");
  if (num !== undefined) {
    const n = document.createElement("span");
    n.className = "num";
    n.textContent = num;
    el.append(n);
  }
  return el;
}

function setDir(el, dir) {
  el.dataset.dir = dir;
  el.querySelector("svg").style.transform = `rotate(${dir * 90}deg)`; // CSSOM, allowed by the CSP
  el.setAttribute("aria-label", `${el.dataset.label || "block"}, ${DIR_NAMES[dir % 4]}`);
}

/** Draws words: a key, then groups of three blocks per letter. */
function renderWords(box, words, { showText = true } = {}) {
  box.replaceChildren();
  for (const w of words) {
    const word = document.createElement("div");
    word.className = "word";
    const blocks = document.createElement("div");
    blocks.className = "blocks";
    blocks.append(tile(w.turns[0], { key: true, label: "key block" }));
    const chars = [...w.text];
    for (let i = 1; i < w.turns.length; i += 3) {
      const letter = document.createElement("span");
      letter.className = "letter";
      const ch = chars[(i - 1) / 3];
      if (showText && ch) {
        letter.dataset.ch = ch;
        letter.title = ch;
      }
      for (let k = 0; k < 3; k++) letter.append(tile(w.turns[i + k]));
      blocks.append(letter);
    }
    word.append(blocks);
    if (showText) {
      const label = document.createElement("span");
      label.className = "label";
      label.textContent = w.text;
      word.append(label);
    }
    box.append(word);
  }
}

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 2600);
}

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    window.prompt("Copy this:", text);
  }
}

// --- Tabs ---
function showTab(name) {
  for (const b of $$(".tab")) b.setAttribute("aria-selected", String(b.dataset.tab === name));
  for (const p of $$(".panel")) p.hidden = p.id !== name;
}
for (const b of $$(".tab")) b.addEventListener("click", () => showTab(b.dataset.tab));

// --- Write ---
let written = [];
async function updateWrite() {
  const text = $("#text").value;
  const bad = unsupported(text);
  $("#warn").hidden = !bad.length;
  $("#warn").textContent = bad.length ? `Skipped, not in the table: ${bad.join(" ")}` : "";
  written = await encode(text, $("#password").value);
  renderWords($("#tiles"), written);
  $("#arrows").textContent = toArrows(written) || "…";
}
$("#text").addEventListener("input", updateWrite);
$("#password").addEventListener("input", updateWrite);
$("#copyArrows").addEventListener("click", () => written.length && copy(toArrows(written), "Arrows copied"));
$("#copyLink").addEventListener("click", () => {
  if (!written.length) return;
  const t = written.map((w) => w.turns.join("")).join("-");
  const lock = $("#password").value ? "&lock=1" : "";
  copy(`${location.origin}${location.pathname}#t=${t}${lock}`, "Link copied. It shows the blocks, not the text");
});
$("#download").addEventListener("click", () => {
  if (!written.length) return;
  const secret = Boolean($("#password").value);
  const { name, files } = datapackFiles(written, $("#text").value, { secret });
  const blob = new Blob([zip(files)], { type: "application/zip" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `terracipher-${name}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(`Saved. In the game run /function terracipher:${name}`);
});

// --- Read ---
let pad = [[0, 0, 0, 0]];
async function updateRead() {
  const words = fromArrows($("#arrowsIn").value);
  const out = $("#decoded");
  if (!words.length) {
    out.textContent = "…";
    return;
  }
  try {
    out.textContent = await decode(words, $("#readPassword").value);
  } catch (e) {
    out.textContent = e.message;
  }
}
function drawPad() {
  const box = $("#pad");
  box.replaceChildren();
  pad.forEach((word, wi) => {
    const blocks = document.createElement("div");
    blocks.className = "blocks";
    word.forEach((dir, i) => {
      const t = tile(dir, { key: i === 0, button: true, label: i === 0 ? "key block, tap to turn" : "tap to turn" });
      t.addEventListener("click", () => {
        pad[wi][i] = (pad[wi][i] + 1) % 4;
        setDir(t, pad[wi][i]);
        padChanged();
      });
      blocks.append(t);
    });
    const w = document.createElement("div");
    w.className = "word";
    w.append(blocks);
    box.append(w);
  });
}
function padChanged() {
  $("#arrowsIn").value = pad.map((w) => w.map((d) => ARROWS[d]).join("")).join(" ");
  updateRead();
}
$("#arrowsIn").addEventListener("input", () => {
  const words = fromArrows($("#arrowsIn").value);
  if (words.length) {
    pad = words;
    drawPad();
  }
  updateRead();
});
$("#readPassword").addEventListener("input", updateRead);
$("#addLetter").addEventListener("click", () => {
  pad.at(-1).push(0, 0, 0);
  drawPad();
  padChanged();
});
$("#addWord").addEventListener("click", () => {
  pad.push([0, 0, 0, 0]);
  drawPad();
  padChanged();
});
$("#clearPad").addEventListener("click", () => {
  pad = [[0, 0, 0, 0]];
  drawPad();
  padChanged();
});

// --- Learn ---
for (const box of $$("[data-demo]")) {
  const turns = box.dataset.demo.split(" ").map(Number);
  turns.forEach((t, i) => box.append(tile(t, { key: i === 0, num: i === 0 ? "key" : String(t), label: i === 0 ? "key block" : TURN_NAMES[t] })));
}
for (const box of $$("[data-word]")) encode(box.dataset.word).then((w) => renderWords(box, w));

function drawTable() {
  const table = $("#table");
  for (const ch of ALPHABET) {
    const row = ROWS.findIndex((r) => r.includes(ch));
    const cell = document.createElement("div");
    cell.className = `cell row${row}`;
    const b = document.createElement("b");
    b.textContent = ch;
    const s = document.createElement("span");
    s.textContent = letterTurns(ch).map((t) => ARROWS[t]).join("");
    cell.append(b, s);
    table.append(cell);
  }
}
drawTable();
$("#toggleTable").addEventListener("click", (e) => {
  const t = $("#table");
  t.hidden = !t.hidden;
  e.target.textContent = t.hidden ? "Show" : "Hide";
});

// Practice: read a word, or write one by turning blocks.
const WORDS = ["GG", "HI", "OAK", "TNT", "BED", "MOB", "BASE", "GOLD", "CAVE", "LAVA", "IRON", "CAKE", "BOAT", "MINE", "SPAWN", "TORCH", "CHEST", "SWORD", "HELLO", "FRIEND", "SECRET", "NETHER", "DIAMOND"];
const stats = JSON.parse(localStorage.getItem("terracipher-practice") || '{"score":0,"best":0,"streak":0}');
let mode = "read";
let target = "";
let attempt = [];
const pick = () => {
  const pool = WORDS.filter((w) => w !== target && w.length <= 3 + Math.min(4, Math.floor(stats.score / 4)));
  return pool[Math.floor(Math.random() * pool.length)];
};
function saveStats(ok) {
  stats.streak = ok ? stats.streak + 1 : 0;
  if (ok) stats.score++;
  stats.best = Math.max(stats.best, stats.streak);
  localStorage.setItem("terracipher-practice", JSON.stringify(stats));
  $("#score").textContent = stats.score;
  $("#best").textContent = stats.best;
}
async function nextQuestion() {
  target = pick();
  const quiz = $("#quiz");
  quiz.replaceChildren();
  const ask = document.createElement("p");
  ask.className = "ask";
  const tiles = document.createElement("div");
  tiles.className = "tiles";
  const fb = document.createElement("div");
  fb.className = "feedback";
  fb.setAttribute("role", "status");
  const row = document.createElement("div");
  row.className = "answer";
  const check = document.createElement("button");
  check.className = "btn small";
  check.textContent = "Check";
  const skip = document.createElement("button");
  skip.className = "btn small ghost";
  skip.textContent = "Next";
  skip.addEventListener("click", nextQuestion);

  if (mode === "read") {
    ask.textContent = "What does this say? Use the table if you need it.";
    renderWords(tiles, await encode(target), { showText: false });
    const input = document.createElement("input");
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("aria-label", "Your answer");
    const go = () => {
      const ok = input.value.trim().toUpperCase() === target;
      fb.className = "feedback " + (ok ? "ok" : "no");
      fb.textContent = ok ? "Correct! 🎉" : `Not quite. It says ${target}.`;
      saveStats(ok);
      if (ok) setTimeout(nextQuestion, 900);
    };
    input.addEventListener("keydown", (e) => e.key === "Enter" && go());
    check.addEventListener("click", go);
    row.append(input, check, skip);
    quiz.append(ask, tiles, row, fb);
    input.focus({ preventScroll: true });
  } else {
    ask.textContent = `Write ${target}. Tap the blocks to turn them. The key is already right.`;
    const want = (await encode(target))[0].turns;
    attempt = want.map(() => 0);
    const blocks = document.createElement("div");
    blocks.className = "blocks";
    attempt.forEach((d, i) => {
      if (i === 0) return blocks.append(tile(0, { key: true }));
      const t = tile(d, { button: true, label: `letter ${Math.ceil(i / 3)}, block ${((i - 1) % 3) + 1}, tap to turn` });
      t.addEventListener("click", () => {
        attempt[i] = (attempt[i] + 1) % 4;
        setDir(t, attempt[i]);
      });
      blocks.append(t);
    });
    const word = document.createElement("div");
    word.className = "word";
    word.append(blocks);
    tiles.append(word);
    check.addEventListener("click", async () => {
      const got = await decode([attempt]);
      const ok = got === target;
      fb.className = "feedback " + (ok ? "ok" : "no");
      fb.textContent = ok ? "Perfect! 🎉" : `That spells ${got}. Keep turning.`;
      if (ok) {
        saveStats(true);
        setTimeout(nextQuestion, 900);
      }
    });
    row.append(check, skip);
    quiz.append(ask, tiles, row, fb);
  }
}
for (const b of $$(".mode")) {
  b.addEventListener("click", () => {
    mode = b.dataset.mode;
    for (const x of $$(".mode")) {
      x.setAttribute("aria-pressed", String(x === b));
      x.classList.toggle("ghost", x !== b);
    }
    nextQuestion();
  });
}
$("#score").textContent = stats.score;
$("#best").textContent = stats.best;

// --- Start ---
/** Opens a shared link (#t=...) in Read. Also when the link is opened in a tab that already shows the site. */
function openFromHash() {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (!hash.get("t")) return false;
  pad = hash
    .get("t")
    .split("-")
    .map((w) => [...w].map(Number).filter((d) => d >= 0 && d < 4))
    .filter((w) => w.length);
  if (!pad.length) pad = [[0, 0, 0, 0]];
  showTab("read");
  if (hash.get("lock")) toast("This message has a password");
  drawPad();
  padChanged();
  return true;
}
window.addEventListener("hashchange", openFromHash);
if (!openFromHash()) drawPad();
updateWrite();
nextQuestion();
