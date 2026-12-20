<div align="center">

<img src="docs/icon.png" width="80" alt="Terracipher icon">

# Terracipher

**A secret language for Minecraft, written with the way blocks are turned.**

Anyone can walk past it. Only people who know Terracipher can read it.

### [▶ Write, read and learn it in your browser](https://claniel.github.io/Terracipher/)

[![Tests](https://github.com/Claniel/Terracipher/actions/workflows/ci.yml/badge.svg)](https://github.com/Claniel/Terracipher/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-e05bd6)](LICENSE)
[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/Claniel)

</div>

<img src="docs/in-game.png" alt="Two rows of magenta glazed terracotta in a grass field, seen from above. Each block has an arrow pointing right, down, left or up.">

<sub>A real screenshot from the automated in-game test. Can you read it? The answer is at the bottom.</sub>

## What you can do

- ✍️ **Write** a message and see it as blocks, ready to build.
- 🔎 **Read** a message by pasting its arrows, or by tapping blocks until they match what you see in the game.
- 🎓 **Learn** it in five minutes with short lessons, the full table and two practice games that keep your score.
- 🔒 **Lock it** with a password, so only friends who know it can read the message.
- 💬 **Send it** anywhere as arrows (`→→↓↑→←→`), or as a link that shows the blocks without the text.
- 🧱 **Build it** by hand in survival, or download a data pack that builds it for you.

Everything runs in your browser. Nothing you type is sent anywhere.

## The language

Use **magenta glazed terracotta**, the block with an arrow on it.

1. **The key.** Every word starts with a key block. Its arrow points the way you read the word.
2. **Turns.** Compare every other block with the key: same way is **0**, a quarter turn right is **1**, turned around is **2**, a quarter turn left is **3**.
3. **Letters.** Each letter is the next three blocks. Written with the key pointing right (→), the table is:

| 1st block ↓ · 2nd block → | → | ↓ | ← | ↑ |
|:---:|:---:|:---:|:---:|:---:|
| **→** | A B C D | E F G H | I J K L | M N O P |
| **↓** | Q R S T | U V W X | Y Z . , | ! ? ' - |
| **←** | 0 1 2 3 | 4 5 6 7 | 8 9 : ; | ( ) " / |
| **↑** | & + = @ | # * % $ | < > _ ~ | ^ [ ] \| |

The 3rd block picks the letter inside the cell: → first, ↓ second, ← third, ↑ fourth. So **H** is `→ ↓ ↑` and **HI** with its key is `→ →↓↑ →←→`.

4. **Gaps.** Leave an empty spot or a different block between words. Every word has its own key, so words can run any way, even like a crossword.

Letters from other alphabets and accents are spelled with plain letters (`Ж` becomes `ZH`, `é` becomes `E`). Anything else, like emoji, is left out and the site tells you.

## Build it in your world

**By hand, in survival too.** When you place magenta glazed terracotta, its arrow points the way you are looking. For the key, look the way the word should read. For every other block, turn yourself to the right by its number of quarter turns (0 straight, 1 right, 2 behind you, 3 left) and place it.

<img src="docs/in-game-close.png" width="560" alt="The same message seen by a player standing next to it: two paths of arrow blocks in the grass.">

**With a data pack.** Press **⬇ Data pack** on the site, put the zip in your world's `datapacks` folder and run `/reload`. Stand where the message should start, look the way it should read and run `/function terracipher:<name>` (the site tells you the name, cheats must be on). It replaces the ground blocks in front of you, so try it somewhere safe first. With a password, the data pack doesn't contain your text at all.

## In the terminal or in your code

```sh
npx terracipher "meet me at spawn"            # arrows to paste in a chat
npx terracipher --decode "→→↓↑→←→ →→←↓"        # back to text
npx terracipher --datapack "meet me at spawn"  # a data pack that builds it
```

```js
import { encode, decode, toArrows } from "terracipher";
import { datapackFiles, zip } from "terracipher/world";

const words = await encode("gg ez", "optional password");
console.log(toArrows(words));
console.log(await decode(words.map((w) => w.turns), "optional password")); // GG EZ
```

## About the password

The password adds extra turns to every letter, picked from a SHA-256 hash of it, so the same word looks completely different. It's a fun lock for a game, **not real encryption**: someone who knows the language and tries hard can still guess a short message. Don't use it for real secrets.

## How it is tested

- **Unit tests** (`npm test`) for the table, every symbol both ways, spelling of other alphabets, passwords, arrow text, the data pack files and the zip writer.
- **Browser tests** run the site in Chromium, Firefox and WebKit on a phone sized screen: writing, reading, links, the data pack download, the lessons and both practice games.
- **In-game tests** start the real Minecraft client on **1.21.4** and **26.4.1** ([Fabric client game tests](gametest)). They install a data pack made by the same code as the site, run it while looking north, east, south and west, then read the blocks back from the world and check they spell exactly what the site shows. The pictures above come from this test.

Other versions may work too, but only these two are tested in the game.

## License

MIT. NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.

If you like it, a ⭐ helps other players find it. 💖 [Sponsoring](https://github.com/sponsors/Claniel) keeps it free.

<details>
<summary>The answer</summary>

`DIAMONDS HERE!`

</details>
