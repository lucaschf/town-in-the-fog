# Town in the Fog

A 2D horror platformer that runs in the browser, in plain JavaScript and WebGL2, without a game engine.

- **Page of the game:** https://lucaschf.github.io/town-in-the-fog/
- **Play:** https://lucaschf.github.io/town-in-the-fog/jogar/

She got off the last bus to start a night shift at the laboratory on the mountain. To get there she has to cross the town on foot, and its old staff still comes to work: a lamplighter who puts out every light, statues paid to weep, a blind housekeeper, a postman who follows footprints, a night attendant who feels every step in the water. She cannot fight. She can look, hide, climb and run.

Five levels and two endings, all playable from start to finish. The text in the game is in Brazilian Portuguese.

![The heroine next to a lit street lamp](docs/images/lit-lamp.jpg)

## Run it

Needs Node 22 or newer.

```sh
npm install
npm run dev        # development server
npm run build      # production build in dist/
npm test           # rules of the level, plus a bot that plays it to the end
npm run lint       # eslint
npm run format     # prettier
npm run site       # web page and game in site-dist/
```

`npm run screenshots` draws the game in known situations and saves the pictures in `screenshots/`. It needs a browser once: `npx playwright install chromium`, or set `CHROMIUM_PATH` to one that is already installed.

## Controls

| Key                | Action                                     |
| ------------------ | ------------------------------------------ |
| Arrows or A / D    | Walk                                       |
| Shift              | Run (loud)                                 |
| Space              | Jump, grab a ledge                         |
| Up / Down or W / S | Climb a ladder or pull up from a ledge     |
| Shift + Down       | Slide down a ladder                        |
| Arrow + Space      | Leap off a ladder                          |
| Down or S          | Crouch. In a hiding spot, hold your breath |
| E or Enter         | Use, read                                  |
| F                  | Flashlight on or off                       |
| Esc                | Pause, settings                            |
| M                  | Sound on or off                            |
| P                  | Show frame rate                            |
| O                  | Show collision shapes                      |

Controllers work too: stick or d-pad, A jumps, X uses, Y is the flashlight, any shoulder button runs and Start pauses. Phones and tablets get buttons on the screen: a pad for the left thumb (up climbs ladders and ledges, down hides) and jump, run, use and light for the right one. What would do something where she stands lights up.

## Android

`android/` is a small app around the web build: full screen, lying on its side, offline and without permissions. The workflow in `.github/workflows/android.yml` builds it on every push to `main`, plays the start of level 1 on an emulator, and puts the APK here:

https://github.com/lucaschf/town-in-the-fog/releases/download/apk/cidade-na-nevoa.apk

To build it at home, with the Android SDK and Gradle 8.13:

```sh
npm run build
cd android && gradle assembleRelease   # app/build/outputs/apk/release/
```

`android/test-key.p12` signs it. The key is public, so it proves nothing about who built an APK. It is only there so that a new one installs over the old one and keeps the saved game. Publishing in a store needs a private key, which must never be committed.

## Layout

| Path                     | What is there                                                 |
| ------------------------ | ------------------------------------------------------------- |
| `src/render/ambience.js` | Fog shapes, foreground, dust, leaves, moths, crows            |
| `src/game/`              | Rules: level data, heroine, Snuffer, story script             |
| `src/render/`            | WebGL2 renderer: scenery, figures, light, fog, sprite anchors |
| `src/audio/`             | All sound, synthesized at run time                            |
| `src/ui/`                | Input, HUD, menu, saved game, frame rate                      |
| `src/strings/`           | Text the player reads, in Brazilian Portuguese                |
| `public/`                | Images the game loads                                         |
| `site/`                  | The web page. Every push to `main` publishes it               |
| `art/`                   | Original drawings and pose guides those images are cut from   |
| `tools/`                 | Scripts that cut the art, draw pose guides, take pictures     |
| `docs/design.md`         | Game design, the five levels, what is done and what is next   |
| `docs/art.md`            | How to make new frames and scenery                            |
