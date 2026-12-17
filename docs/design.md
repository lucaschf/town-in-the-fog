# Game design

## Idea

A young woman alone with a phone. She cannot fight. She can look, hide, climb and run. Each level has one creature with one clear rule, and the player learns the rule before it becomes dangerous.

The look is a painted cartoon with thick outlines, in sickly teal and green, with cyan as the only clean colour (her boots, the phone, a few signs).

## Levels

| #   | Level                             | Status   |
| --- | --------------------------------- | -------- |
| 1   | Town in the fog (Cidade na Névoa) | Playable |
| 2   | Cemetery and swamp                | Planned  |
| 3   | Mansion                           | Planned  |
| 4   | Village in the blizzard           | Planned  |
| 5   | Flooded laboratory                | Planned  |

The goal is about two hours in total. Creatures and rules for levels 2 to 5 are still open.

## Level 1

**Creature: the Snuffer (o Apagador).** A lamplighter who was dismissed when the town got electric light. If he cannot light the lamps, nobody will. He goes to lit lamps and puts them out.

What he does:

- patrols, and walks to any lit lamp to snuff it. A lamp that was just lit makes him hurry
- goes to look when he hears running
- hunts when he sees her or her flashlight
- loses her when she hides in the dark, and searches for a while before leaving

She can hold her breath for 7 seconds in a hiding spot. A child's note teaches this ("count to seven").

Route:

1. **Last stop.** Walking, climbing the truck, first notice about lights.
2. **Rooftops.** Ladder, jumps, the fuse. The Snuffer is seen from above for the first time.
3. **First gate.** The fuse box needs power, and using it makes him come.
4. **Market.** He patrols the street. Lighting a lamp works as bait. The key is on the pharmacy roof.
5. **Sunken street.** The floor is gone. Ledge climbing and running jumps.
6. **Chase.** He stares, then rushes. Run to the cemetery gate.

## Status

Done: every animation, all six sections, checkpoints and saved game, sound, touch buttons, collisions traced from the art.

Not checked yet:

- sound by ear, only that it runs without errors
- touch buttons on a real phone

## Next

1. Find out from Lucas whether running still feels stiff. If so, double the run from 8 to 16 frames.
2. Refine the ledge climb and the crouch transition.
3. Make level 1 longer. A bot that knows the way takes 2:30, so a first run is probably around 5 minutes, and the target is 5 to 8.
4. Start level 2. `game.js` and `level1.js` hold one level today, so split the level script from the general rules first.
