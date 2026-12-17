# Art pipeline

Images are drawn by an image generator (ChatGPT so far, it kept the character much better than Gemini) on a flat magenta background, then cut by scripts. The originals are in `art/`, stored as lossless WebP.

```
art/guides/<sheet>.jpg  ->  generator  ->  art/heroine/<sheet>.webp  ->  public/sprites/heroine/<frame>.webp
                                           art/environment/*.webp    ->  public/art, public/sprites/snuffer
```

The scripts need Python: `pip install opencv-python-headless numpy pillow`.

## Heroine frames

1. **Pose.** Add the frames to `tools/pose-rig/poses.js` and group two of them in a sheet. Look at the result with `node tools/pose-rig/render.mjs <sheet>`, then write it to `art/guides` with `--save`.
2. **Draw.** Give the generator the guide and a finished drawing of her from `art/references`. Ask it to redraw the guide in the style of the reference. Points that matter in the prompt:
   - keep each pose, size and position exactly as in the guide, including which leg is in front
   - same face, hood, jacket, shorts, tights, gloves and boots as the reference
   - flat `#FF00FF` background, no shadow, no floor, no text
   - two separate figures that do not touch each other
3. **Save.** Put the result in `art/heroine/<sheet>.webp`, lossless: `Image.open(x).convert("RGB").save(y, lossless=True)`.
4. **Cut.** `python3 tools/cut_sprites.py <sheet>`.
5. **Phone.** If she holds the phone, add `phone` to the frame in `src/render/heroine-frames.json`: how far its tip is from her feet, forward and up, in game units. Set `phoneDrawn` to `true` if it is in the drawing. With `false` the game draws one at that point.
6. **Check** the frame in the game, next to its neighbours.

### Options in `art/guides/guides.json`

| Field        | Meaning                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `root`       | Point of the guide that stays on the player's position                                                                   |
| `fixedScale` | Trust the guide's scale. Without it the scale follows how tall she was drawn                                             |
| `tint`       | `match-walk` or `neutral`. Pulls her clothes and skin to the same colours, because the generator drifts                  |
| `guide`      | `false` if there was no usable guide and the root was measured on the drawing itself (`faint-2`, `ladder-1`, `ladder-2`) |
| `frame`      | `null` skips a cell. `jump-1` and `jump-2` each have one that was redrawn elsewhere                                      |

`guides.json` describes the guides the current drawings were made from. `render.mjs --save` replaces that entry, so only save a sheet you are about to redraw.

### Ladder

The ladder faces the viewer, so she climbs it seen from behind. The side-view rig cannot pose that: `python3 tools/pose-rig/back_view.py` draws a simple mannequin with hands and feet on the rungs, into `screenshots/guides`. Two drawings make the whole climb, because every other step is mirrored. `ladder-top-0` and `ladder-top-1` take her over the edge of the roof, and the side-view crouch finishes the move. See `LADDER_EXIT` in `heroine.js`.

### Known problems

- Describing a pose in words is not enough. The generator swaps the near and far legs. Always send a guide.
- More than two figures per sheet means fewer pixels for each one.
- Loose clothes drift. If the jacket flaps in one frame and not in the next, the cycle flickers. Say in the prompt how it must sit, and compare neighbours side by side.
- It tends to change the shorts. `art/references/shorts.jpg` is a close-up of the right ones.

## Creatures

The Snuffer, the mourners, the housekeeper, the postman and the night attendant have a four-frame walk and a four-frame run, one sheet for each: `snuffer-glide`, `snuffer-rush`, `mourner-walk`, `mourner-run`, `housekeeper-walk`, `housekeeper-run`, `postman-walk`, `postman-run`, `attendant-walk`, `attendant-run`. The Snuffer has three more drawings for putting out a lamp, in `snuffer-gesture`. `bell` is where his bell is in a frame, and `BELL_REACH` in `snuffer.js` how far it is from him when it covers a lantern. `anchor` in their frames file is the middle of the body, and `scale` makes up for sheets drawn smaller than the others. Ask for crouched or running figures in two rows of two, or they come out too small.

The robe of the Snuffer also sways in the shader (`creature` in `src/render/gl.js`). The mourners are stone, so they do not sway, and their frames change with the distance walked: they move in jerks, like puppets.

## Rooms

The mansion is made of whole rooms: `room-hall`, `room-dining` and `room-library` are 3:2 images with no magenta, all with the same wainscoting height, so they can stand side by side. A column hides each seam. `WINDOWS` in `lighting.js` says where the light comes in.

## Light and finish

Each level sets its `scenery.look` in `map.js`: how wet the ground is, how deep it shines, and the colour of its shadows and lights. The town is green with warm windows, the cemetery is blue, the mansion is brown, the village is blue, the laboratory is green again, with no warm light but the desk lamp and the last door. A level can also set the colour of the moonlight on the edges (`moonlight`), of the fog (`mistTint`) and of the things that block nothing (`backdrop`). `finishScene` in `src/render/gl.js` applies it to the whole frame, with the glow, the reflections and the film grain.

`LEAN` in `surroundings.js` says how much the wind moves each object. `LIT_WINDOWS` and `PORTRAITS` in `ambience.js` hold positions measured on the art, so measure them again if that art changes.

## Putting things in the place

Drawings come with their own neutral light, so the renderer does the rest:

- **Depth.** The floor is seen a little from above. `DEPTH` in `look.js` says how far into it each kind of thing stands: scenery at the back, characters closer, hiding spots in front. Collisions do not know about it.
- **Shadows.** `castShadows` draws two from the same picture: one on the ground towards the viewer, and a soft one on the wall behind. They fall away from the nearest light, or from the moon.
- **Light.** `airAt` gives each figure the colour of the night, light that comes back from the ground, the nearest lamp, candle or fire on one side, and mist at its foot. Her cyan soles are left alone. `scenery.air` sets the colours of each level.
- **Clumps.** Weeds, leaves, rubble or snow gather at the foot of things (`scenery.clumps`, placed by `placeClumps`). They keep away from rugs, broken china, ice, boardwalks and water, because those change how she plays.

## Notes and fonts

Each note is written on a drawn sheet, `public/art/papers`, with the hand of whoever wrote it. `PAPERS` in `src/ui/hud.js` gives each note its sheet, and `src/notes.css` the hand, the margins and the tilt. A sheet is 3:2, empty in the middle. The fonts are in `src/fonts`, with their licenses: check that a new one has ã, õ and ç.

## What covers what

The alpha of the scene buffer remembers what stands in front of the walls. Light that comes from a wall (lit windows, chalk, the eyes of the portraits) uses `blendAddBehind` and `openBehind`, so people and furniture cover it. Draw anything that belongs to the wall before `startFront`.

Chalk signs always have a board. `mark(name, x, board)` in `map.js` places both, so keep the board clear of other objects.

## Scenery, items and the Snuffer

`marks.webp` is white chalk on black, not magenta: its brightness becomes opacity, and the game tints it.

Everything the player sees as an object is drawn art. Only light, fog, shadows, fire, snow, ice on the ground, footprints and the line 3 cable are made by code, in `src/render/generated-textures.js`, `scenery.js`, `lighting.js` and `snow.js`.

The ladder art is cut to exactly six rungs and stacked, so its rungs stay under her hands (`RUNG` in `heroine.js`).

Sheets in `art/environment` have separate objects on magenta, with space between them. `python3 tools/cut_environment.py` cuts all of them and finds the Snuffer's eyes. A new sheet needs its list of names in that script, from left to right and the top row first.

A new object the player can stand on also needs collision steps in the `map.js` of its level and `tools/silhouette.py`.
