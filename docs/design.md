# Game design

## Idea

A young woman alone with a phone. She cannot fight. She can look, hide, climb and run. Each level has one creature with one clear rule, and the player learns the rule before it becomes dangerous.

The look is a painted cartoon with thick outlines, in sickly teal and green, with cyan as the only clean colour (her boots, the phone, a few signs).

## Levels

| #   | Level                             | Status   |
| --- | --------------------------------- | -------- |
| 1   | Town in the fog (Cidade na Névoa) | Playable |
| 2   | Cemetery and swamp                | Playable |
| 3   | Mansion (A mansão)                | Playable |
| 4   | Village in the blizzard           | Planned  |
| 5   | Flooded laboratory                | Planned  |

Each level should take 10 to 15 minutes on a first run, about one hour in total. Two hours was the first idea, and Lucas agreed to cut it: the same mechanic stretched for longer stops being scary. Creatures and rules for levels 4 and 5 are still open.

**Places.** Each level has its own colour, echo, footsteps and small sounds: gutters and drizzle in the town, crickets, frogs and an owl in the cemetery, ticking clocks and steps on the floor above in the mansion. Figures stand behind lit windows and portraits follow her with their eyes. They are harmless, and gone when she comes close.

## Level 1

**Creature: the Snuffer (o Apagador).** A lamplighter who was dismissed when the town got electric light. If he cannot light the lamps, nobody will. He goes to lit lamps and puts them out.

What he does:

- patrols, and walks to any lit lamp to snuff it. A lamp that was just lit makes him hurry
- goes to look when he hears running
- hunts when he sees her or her flashlight
- cannot see through trams, but sees her standing on one
- loses her when she hides in the dark, and searches for a while before leaving

She can hold her breath for 7 seconds in a hiding spot. A child's note teaches this ("count to seven").

**The phone light.** It has to be worth its risk: he sees it from almost three times as far. The market and line 3 are dark zones (`darkZones`), where without the light she only sees what is next to her. The light also shows the chalk marks the lamplighters left on hoardings and, in the mansion, on slates. They warn, point to hiding spots and tell that only one of the twelve is left. They keep glowing for a moment after the light goes off, so lighting, memorizing and walking in the dark is the intended way to play.

**Fear.** Watchers stand in the gaps between buildings and vanish when the light touches them. They are harmless and never stand where they could be mistaken for a patrol in the middle of a puzzle. The phone falters when he is near. His face fills the screen for half a second when he catches her, so use it for nothing else. Shaking and flickering are off when the system asks for reduced motion.

Route:

1. **Last stop.** Walking, climbing the truck, first notice about lights.
2. **Rooftops.** Ladder, jumps, the fuse. The Snuffer is seen from above for the first time.
3. **First gate.** The fuse box needs power, and using it makes him come.
4. **Market.** He patrols the street. Lighting a lamp works as bait. The key is on the pharmacy roof.
5. **Tram yard.** There are two of them now. Each patrols half of the yard, and the trams in the middle block their sight and have to be climbed.
6. **Line 3.** The gate opens only while the three lamps on the cable are lit at once, and he keeps putting them out. Lighting the first lamp of the street, which is not on the line, draws him away.
7. **Sunken street.** The floor is gone. Ledge climbing and running jumps.
8. **Chase.** He stares, then rushes. Run to the cemetery gate.

Patrols must turn back at least 1000 units from any hiding spot. Closer than that he lingers within her 7 seconds of breath. A test checks it.

## Level 2

**Creature: the mourners (as carpideiras).** Twelve women were paid to cry at a burial and forbidden to stop, until they turned to stone. They turn the light rule of level 1 around: a mourner is only a statue while light falls on her, and walks when it does not. Some statues never move, and they look exactly the same.

- they take 0.9 s to wake after the light leaves them. That is the rhythm of the level: look, work for a moment, look again
- they lift their faces, walk in jerks from far away, and run when they are near
- on top of a crypt, or hanging from its edge, she is safe
- burning candles hold everything near them for 13 s

Turning a winch takes both hands, so the phone goes dark. Letting go keeps the progress.

Route:

1. **The way in.** Rules on the notice board, a statue that only wakes after she has gone by.
2. **The crank.** On top of the burial niches. Then the first winch, with one or two of them coming.
3. **The avenue.** One ahead, one behind, candles, stone tombs to climb over, mud that does not let her run.
4. **The swamp.** Floating coffins that sink under her weight. One mourner waits on the island.
5. **The chapel.** In the dark, with one on each side and a long winch. She hears them before she sees them.
6. **Procession.** The bell wakes all of them. Run to the mansion gate.

## Level 3

**Creature: the housekeeper (a Governanta).** She is blind and hunts by sound, so each level has its own sense: light attracts in level 1, light holds in level 2, and here light means nothing. The phone is safe to use, and her steps are not.

- rugs swallow her steps, wood creaks, broken glass gives her away even when she walks. Rings on the floor show how far each sound goes
- someone who stands still does not exist, unless the housekeeper walks into them. Wardrobes and bookcases are safe
- all the clocks strike together every 12 s, for 3 s. Nobody hears anything near one, so that is the moment to run
- a record draws her in until it ends, and covers the sounds next to it
- a faint sound makes her check, a clear one makes her run. She always stops to listen first, and that is the chance to react
- doors are heavy and loud. They keep their progress when she lets go

Route:

1. **The hall.** House rules, the first loose boards.
2. **The corridor.** One housekeeper, wardrobes, the first clock and the first record. The door.
3. **The dining room.** Broken china on the floor, tables to cross over it.
4. **The library.** Dark. Over the bookcases to the key, then down and out.
5. **The music room.** Two housekeepers and one record.
6. **Midnight.** Both of them come. Run to the way out, into the snow.

Patrols turn at least 800 units away from a wardrobe, and she holds her breath only within 650 units here. A test checks it.

## Status

Done: every animation, levels 1 to 3 from start to end, checkpoints and saved game, sound, touch buttons, collisions traced from the art.

Not checked yet:

- sound by ear, only that it runs without errors
- touch buttons on a real phone

## Next

Waiting for Lucas to play: how dark the market is, how hard line 3 is, whether the synthesized screams and whispers work, and the whole of levels 2 and 3.

1. Adjust the levels to what he says.
2. Refine the ledge climb and the crouch transition.
3. Make the levels longer. A bot that knows the way takes 3:45 in level 1, 1:20 in level 2 and 3:20 in level 3.
4. Start level 4, the village in the blizzard.
