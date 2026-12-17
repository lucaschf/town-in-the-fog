# Town in the Fog

2D horror platformer, plain JavaScript modules and WebGL2, no game engine. Read `docs/design.md` for the game, its status and next steps, and `docs/art.md` before touching any image.

## Language

- Code, comments, docs, commits and pull requests are in English.
- Text the player reads is Brazilian Portuguese. It lives in `src/strings/pt-BR.js` and `index.html`.
- Talk to the author in Brazilian Portuguese.

## Commands

```sh
npm install
npm test                 # fast, run after any change in src/game
npm run lint
npm run format:check
npm run build
npm run screenshots -- truck chase   # only some scenes, see SCENES in tools/screenshots.mjs
npm run screenshots -- --collision   # solids outlined over the art
npm run screenshots -- --site        # pictures of the web page
npm run site             # web page and game, as GitHub Pages serves them, in site-dist/
```

If Playwright has no browser, look for one in `/opt/pw-browsers` and pass it as `CHROMIUM_PATH`.

## Adding a level

Each level is a folder in `src/game`: `map.js` fills a `Level` with scenery, solids and zones, and a class that extends `Game` adds its creatures, interactions and script. `src/game/game.js` lists what a level can define. Register the class in `LEVELS` in `src/main.js`, and write a bot in `tests/play-<level>.js` that finishes it.

## Conventions

- Units: the heroine is 650 units tall. x grows right, **y grows down**, the street is y = 0. Level data uses heights above the street, so a height `h` is drawn at y = `-h`.
- `src/game` never touches the DOM, drawing or sound. It gets input through `game.step(dt, input)` and reports through `game.events`. That is what lets the tests play the level.
- Physics steps are at most 0.0084 s, whatever the screen refresh rate.
- Collision shapes follow the drawing, not its bounding box. Measure with `python3 tools/silhouette.py <name>` and check with `--collision`.
- `solidProp` is for what holds her and gets the light on its edge. Scenery is `prop` with `isBackdrop`. Never make one look like the other.
- Sprite anchors in `heroine-frames.json` come from `tools/cut_sprites.py`. Only `phone` (tip of the phone, where the light starts) and `phoneDrawn` are written by hand.

## Before calling a change done

1. `npm test`, `npm run lint`, `npm run format:check` and `npm run build` pass.
2. For anything visible, take screenshots and look at them.
3. If the level's timing changed on purpose, update its bot in `tests/play-*.js`. It must finish the level.

## Decisions already made

- The heroine's design is final: adult, mid-20s, hood, black bob, smudged makeup, cropped charcoal jacket, denim shorts, torn tights, fishnet gloves, chunky boots with cyan soles. Improve her animations, do not redesign her.
- Every frame is a full drawing. The cut-out puppet look was rejected. The rig in `tools/pose-rig` only makes pose guides.
- She takes about 28% of the screen height. Bigger felt cramped.
- Controls must respond at once. Even small delays in turning and jumping are noticed.
- The light must come out of the phone in every frame.
- Original characters and monsters only.
