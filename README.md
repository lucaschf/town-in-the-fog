# Town in the Fog

A 2D horror platformer that runs in the browser. Five levels are planned, about one hour in total. The first four are playable from start to finish: the town, the cemetery, the mansion and the village in the blizzard.

The last bus is gone. Something is putting out the town lamp by lamp, and your phone's flashlight is the only light left. Light lets you see, but it also calls him.

![The heroine next to a lit street lamp](docs/images/lit-lamp.jpg)

## Run it

Needs Node 22 or newer.

```sh
npm install
npm run dev        # development server
npm run build      # production build in dist/
npm test           # rules of the level, plus a bot that plays it to the end
npm run format     # prettier
```

`npm run screenshots` draws the game in known situations and saves the pictures in `screenshots/`. It needs a browser once: `npx playwright install chromium`, or set `CHROMIUM_PATH` to one that is already installed.

## Controls

| Key                | Action                                     |
| ------------------ | ------------------------------------------ |
| Arrows or A / D    | Walk                                       |
| Shift              | Run (loud)                                 |
| Space              | Jump, grab a ledge                         |
| Up / Down or W / S | Climb a ladder or pull up from a ledge     |
| Down or S          | Crouch. In a hiding spot, hold your breath |
| E or Enter         | Use, read                                  |
| F                  | Flashlight on or off                       |
| Esc                | Pause, settings                            |
| M                  | Sound on or off                            |
| P                  | Show frame rate                            |
| O                  | Show collision shapes                      |

Phones and tablets get on-screen buttons.

## Layout

| Path                     | What is there                                               |
| ------------------------ | ----------------------------------------------------------- |
| `src/render/ambience.js` | Fog shapes, foreground, dust, leaves, moths, crows          |
| `src/game/`              | Rules: level data, heroine, Snuffer, story script           |
| `src/render/`            | WebGL2 renderer, light and fog, sprite anchors              |
| `src/audio/`             | All sound, synthesized at run time                          |
| `src/ui/`                | Input, HUD, menu, saved game, frame rate                    |
| `src/strings/`           | Text the player reads, in Brazilian Portuguese              |
| `public/`                | Images the game loads                                       |
| `art/`                   | Original drawings and pose guides those images are cut from |
| `tools/`                 | Scripts that cut the art, draw pose guides, take pictures   |
| `docs/design.md`         | Game design, the five levels, what is done and what is next |
| `docs/art.md`            | How to make new frames and scenery                          |
