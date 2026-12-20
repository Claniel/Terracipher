# Contributing

Thanks for helping!

- The language lives in `docs/codec.js` and the Minecraft side in `docs/world.js`. The site uses them directly, there is no build step.
- Unit tests: `npm test` (Node 20 or newer, no install needed).
- Browser tests: `npm install` and `npx playwright install`, then `npm run test:browsers`. They run the site in Chromium, Firefox and WebKit.
- In-game tests: `node tools/datapack.mjs "Diamonds here!" --out /tmp/tc` prints three variables. Export them, then `cd gametest && ./gradlew -p mc-26.4.1 runClientGameTest` (Java 25; wrap it in `xvfb-run -a` on a Linux machine without a screen).
- Please keep the table of letters stable. Changing it would make old messages unreadable.
