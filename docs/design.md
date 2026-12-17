# Game design

## Idea

A young woman alone with a phone. She cannot fight. She can look, hide, climb and run. Each level has one creature with one clear rule, and the player learns the rule before it becomes dangerous.

The look is a painted cartoon with thick outlines, in sickly teal and green, with cyan as the only clean colour (her boots, the phone, a few signs).

## Story

She answered an ad for a night shift at the laboratory and got off the last bus at the last stop, at 23:47. To get there she has to cross the whole town on foot.

Every creature is somebody who used to work for the town and was dismissed, or whom nobody told it was over: the lamplighter, the women paid to weep, the housekeeper, the postman. None of them stopped coming to work. The letter she delivers to herself in level 4 is from the laboratory, whose door is already open. In level 5 she meets the man who had her shift until that night. He does not want to hurt her, he wants to go home, and for that somebody has to take his coat. She can take it, and the town stays as it was, with one more name among its staff. Or she can cut the power: without electric light the old jobs are over for everybody, and the first bus takes her home.

The web page in `site/` tells this story, so keep both in step.

## Levels

| #   | Level                             | Status   |
| --- | --------------------------------- | -------- |
| 1   | Town in the fog (Cidade na Névoa) | Playable |
| 2   | Cemetery and swamp                | Playable |
| 3   | Mansion (A mansão)                | Playable |
| 4   | Village in the blizzard (A vila)  | Playable |
| 5   | Flooded laboratory                | Playable |

Each level should take 10 to 15 minutes on a first run, about one hour in total. Two hours was the first idea, but the same mechanic stretched for longer stops being scary.

**Places.** Each level has its own colour, echo, footsteps and small sounds: gutters and drizzle in the town, crickets, frogs and an owl in the cemetery, ticking clocks and steps on the floor above in the mansion, wind and cracking pines on the mountain, drops and groaning pipes in the laboratory. Two or three times a minute something is heard far away, just under the wind (`src/audio/night.js`): an owl, wolves, a raven and somebody crying in the cemetery, a music box and steps in the mansion, a dog and a siren in the town, wolves and groaning ice on the mountain, a door and steps in the laboratory. They are harmless too, and keep quiet while a creature is near, so they never hide its sounds. Figures stand behind lit windows and portraits follow her with their eyes. They are harmless, and gone when she comes close.

## Level 1

**Creature: the Snuffer (o Apagador).** A lamplighter who was dismissed when the town got electric light. If he cannot light the lamps, nobody will. He goes to lit lamps and puts them out.

What he does:

- his bell rings with his steps, so he is only silent when he stands still
- patrols, and walks to any lit lamp to snuff it. A lamp that was just lit makes him hurry. The bell on his crook is a candle snuffer: he lowers it over the lantern, the flame runs out of air, and for a moment its light burns inside the bell while his eyes feed on it. That takes three seconds, and nothing else matters to him unless he sees her
- goes to look when he hears running
- hunts when he sees her or her flashlight
- cannot see through trams. On top of one he cannot reach her, and he only looks up when her light is on
- loses her when she hides in the dark, and searches for a while before leaving

She can hold her breath for 7 seconds in a hiding spot. A child's note teaches this ("count to seven").

Touching the drawing of a hiding spot is enough to hide: crouching there moves her in behind it. The screen says when she can hide and when she is hidden. (The safe area used to be smaller than the drawing, and the player was caught while crouching at its end.)

**The phone light.** It has to be worth its risk: he sees it from almost three times as far. The market and line 3 are dark zones (`darkZones`), where without the light she only sees what is next to her. The light also shows the chalk marks the lamplighters left on hoardings and, in the mansion, on slates. They warn, point to hiding spots and tell that only one of the twelve is left. They keep glowing for a moment after the light goes off, so lighting, memorizing and walking in the dark is the intended way to play.

**Fear.** Watchers stand in the gaps between buildings and vanish when the light touches them. They are harmless and never stand where they could be mistaken for a patrol in the middle of a puzzle. The phone falters when he is near. His face fills the screen for half a second when he catches her, so use it for nothing else. Shaking and flickering are off when the system asks for reduced motion.

Route:

1. **Last stop.** Walking, climbing the truck, first notice about lights.
2. **Rooftops.** Ladder, jumps, the fuse. The Snuffer is seen from above for the first time.
3. **First gate.** The fuse box needs power, and using it makes him come.
4. **Market.** He patrols the street. Lighting a lamp works as bait. The key is on the pharmacy roof.
5. **Tram yard.** There are two of them now. Each patrols half of the yard, and the trams in the middle block their sight and have to be climbed. Their roofs are a place to wait in the dark until he has walked by. (At first he saw and caught her up there, and the player got stuck.)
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

**The vigil.** Between the swamp and the chapel. Its gate opens only while three racks of candles burn at once, and each one lasts 13 s. They stand 2650 units apart, with three mourners in between, and the middle one is on top of a tomb. Each rack also holds whoever is near it, so the way through is from light to light. The one on the tomb is there to climb down among those who wait below. A perfect run leaves about four seconds. There is nothing to climb on the far side: from the top of a tomb the phone shines over the head of whoever stands next to it, and that was not fair.

Route:

1. **The way in.** Rules on the notice board, a statue that only wakes after she has gone by.
2. **The crank.** On top of the burial niches. Then the first winch, with one or two of them coming.
3. **The avenue.** One ahead, one behind, candles, stone tombs to climb over, mud that does not let her run.
4. **The swamp.** Floating coffins that sink under her weight. One mourner waits on the island.
5. **The vigil.** Three racks at once, from light to light.
6. **The chapel.** In the dark, with one on each side and a long winch. She hears them before she sees them.
7. **Procession.** The bell wakes all of them. Run to the mansion gate.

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

## Level 4

**Creature: the postman (o Carteiro).** His eyes froze shut long ago. He has only his nose, so he follows footprints in the snow, from each one to the next fresher one, until the trail ends. Light and sound mean nothing to him.

- wood, ice and roofs keep no footprints. Boardwalks run around most sheds, so a trail can be broken before hiding
- if the trail leads to the shed where she is, he opens it
- a gust wipes every footprint. It comes every 17 s, lasts 4 s, and the mountain howls 1.6 s before. He cannot smell anything while it blows, and it covers her breathing
- within 400 units in front of his nose he needs no trail
- the door of a mailbox calls him from anywhere on his round

**The cold.** She freezes after about a minute in the open, faster in a gust. Frost closes in from the edges of the screen. A barrel burns for 45 s and warms her up in three. In a shed the cold stops, but does not go down.

Route:

1. **The road.** Blizzard notice, the first fire, his notebook, one patrol.
2. **The village.** Three letters from the post office, one for each mailbox. Every delivery calls him. One letter is addressed to her, from the laboratory.
3. **The river.** Loose ice that sinks under her weight.
4. **The forest.** Dark. Two of them, deep snow that does not let her run, a frozen stretch where she slides, a long winch.
5. **The avalanche.** He runs ahead of it, after her. Run to the steel door in the mountain.

Patrols turn at least 900 units away from a shed. A test checks it.

## Level 5

**Creature: the night attendant (o Plantonista).** He had the job before her. The water took his eyes, and now he feels through it: every step in the water reaches him as a wave. Rings on the water show how far each one goes.

- walking makes small waves, running and jumping make big ones. Standing still makes none, unless he walks into her
- he never leaves the water. On a desk, a gurney or a sill she is safe even next to him
- a faint wave makes him check, a clear one makes him run. He always listens first, as the housekeeper does
- flasks break far away and call him there
- a loose cable puts a current in the water for 1.2 s in every 7, and sparks for 1.2 s before. It stops him for 6.5 s, and it stops her for good. He waits for it on his round, but not when he is after her
- a cabinet does the same when she pulls its switch. Its sill keeps her dry
- the wheels are rusted and shake the water all the time, so each one brings him. An empty basin takes him down the drain

Route:

1. **The reception.** Rules of the shift, the time clock with twelve cards, the first water.
2. **The corridor.** Desks, lockers, flasks and the first wheel.
3. **The ward.** Dark, with loose cables. The badge is on a gurney at the far end.
4. **The pumps.** Three wheels and two cabinets. He has to be stopped to get each one open.
5. **The tank.** Too deep to walk. The wheel on the racks fills it, and she crosses on the rafts while he swims below.
6. **The control room.** No danger. The coat waits on the chair, and the breaker is behind him.
7. **The flood.** Only after the power is cut. Run to the last door, which he holds open.

Both endings have a picture and their own words. After the coat the player can go back to the choice.

**Music and crickets.** Each level has slow, original music far behind everything else (`src/audio/music.js`): an untuned piano in the town, a cello in the cemetery, a celesta waltz in the mansion glasses on the mountain and the cello again, lower, in the laboratory. It fades as a creature comes near and rests after each time through. Crickets (`src/audio/crickets.js`) sing in the town and the cemetery, faintly in the mansion, and go silent when a creature is near, so the silence is a warning.

## How she moves

Every movement has drawings for its beginning and its end, and any key cuts them short, so they never cost time:

- a jump from a standstill has five drawings, chosen by how fast she rises or falls. With a run-up she leaps instead, with four, lands on the leading foot and runs on
- walking, braking, crouching and landing each have their own way back to rest (`SETTLE` in `heroine.js`)
- with the run key held the first step is already a running one

Nothing waits for an animation. `tests/movement.test.js` checks it:

- a jump leaves the ground in the same step as the key. The wind-up drawing is only shown on the way up
- from a full run she is running the other way in less than 0.4 s
- a jump or a use key pressed a moment too early counts, also on the way up over an edge
- a tap shorter than a frame is not lost, and two keys for the same direction do not cancel each other
- on a ladder: run and down slides, a direction and jump leaps off to that side, and a direction held at the top walks on
- when she runs out of breath she coughs and gives herself away, but she can run at once. At the start of the first chase she stops for less than half a second, and only the first time

The camera holds on to her tightly, and how far ahead it looks changes slowly. So turning back does not drag the whole picture along, and neither does stepping onto a box (`moveCamera`).

## Obstacles

The same two signs in every level tell what holds her from what is only scenery:

- everything she can stand on has a thin pale light along its upper edge (`src/render/ledges.js`). It grows as she comes near, and pulses when she pushes against it
- scenery is darker and further back, and never has that light. What she can use but not climb is in between

Going over things:

- up to her hip (235 units) she walks up with one foot on the edge, or hops over it running, without a jump, and steps down without floating or making noise
- up to her chest, one press of jump next to it is enough, even without a direction. Holding the direction carries her on
- right after she pushes against something higher, the screen says which key climbs it
- running, she goes over in half the time and keeps most of her speed. A well-timed jump keeps all of it

Against anything she cannot step over, gates too:

- at a run she stops herself with a hand, or at her hips if it is low, bounces back and then steps up to it. There is a thud and a small shake, and the creatures hear nothing more than her steps
- walking, or still pushing after that, she lays a hand on it and looks up for a way, and now and then back over her shoulder
- jumping, turning or crouching cuts it short, and a jump pressed a moment too late still has the speed of her run

`ARM` in `heroine.js` is how far she stands so that the drawn hand touches it. `tests/bump.test.js` checks all this.

`tests/obstacles.test.js` tries every obstacle of every level, with all the steps it is made of. (A sled has two. She used to stop in front of it, because the second one took the room over the first, and the test skipped whatever had a neighbour.)

## Menu

Escape or the Menu button pauses the game. The menu goes back to the last checkpoint or to the title, and has the settings: volume, music, ambience, brightness, quality, screen shake and full screen. They are kept in the browser (`src/ui/settings.js`). Leaving the tab pauses too. M turns the sound on and off.

## Touch screens

`src/touch.css` draws the buttons and `src/ui/input.js` reads them. The pad is one surface, so the thumb slides from walking to climbing without letting go (`padWay`). Walking has the wider share of it: a thumb drifts down, and crouching by accident stops her. Running is a toggle. `lightKeys` in `hud.js` makes the buttons stand out that would do something where she is.

The Android app (`android/`, see the README) is the same web build in a `WebView`. Its back button calls `townInTheFog.goBack()`.

## Coming back

When she faints she has the controls back in under two seconds, and faster when it is the same place again. Creatures wait until the player presses a key, and nobody may stand within reach of a checkpoint. `tests/respawn.test.js` tries every checkpoint of every level. (A mourner used to wait right behind the first gate of the cemetery, and the player fainted there in a loop.)

From level 3 on, hiding places and a few quiet corners save too (`level.rests`), while no creature is near or after her. The story checkpoints alone left up to three minutes to repeat. Whoever would start next to such a place starts at the far end of the round instead.

## The end of a level

`exit` in each `map.js` says where it is, and `stepEnding` in `game.js` plays it. It takes four to five seconds, without a moment in which she stands around:

- in levels 1 and 2 she runs through the arch, the gate slams behind her, whoever was after her stays on the other side, and she turns to look
- in the others she runs into the light of a door. It slams in the faces of the housekeepers, and on the mountain the avalanche covers it. The attendant holds the last one open

The result is written over that last image. (Before, she walked into the edge of the screen and stood there for six seconds, past doors that stayed closed, and then everything went black.)

## Waiting

A patrol and a clock (or a gust) can miss each other for a minute, and then the player sits in a wardrobe doing nothing. Two things keep that short, and neither can be seen:

- a creature on the way back to her hurries while it is out of the picture (`src/game/patrol.js`)
- the clocks of the mansion and the wind of the mountain come early when she has stood still for a moment and the way is clear (`isReadyToGo` in `game.js`). Their warning comes first, as always

And there is always something else to do than wait: the first table of the dining room, the last woodpile of the forest and the roof of the post office are out of reach, the beds of the ward can be crossed without touching the water, and a crate of flasks floats next to the second locker of the corridor.

With this the bot stands still for 73 s instead of 141 in level 3, 96 instead of 248 in level 4 and 130 instead of 254 in level 5.

## Loading

Only the pictures of one level are on the GPU, about 300 MB instead of 570 (`src/render/assets.js`). Whatever the level's data names is found by itself. What the drawing code asks for by name goes into `OF_LEVEL`. The next level is downloaded during the ending of the one before it.

## Status

Done: every animation, all five levels from start to end, both endings, checkpoints and saved game, sound, touch buttons, collisions traced from the art.

Not checked yet:

- sound by ear, only that it runs without errors
- touch buttons and the Android app on a real phone, only with simulated fingers and on an emulator
- a real controller, only a simulated one

## Next

Waiting for a playtest: how dark the market is, how hard line 3 is, whether the synthesized screams and whispers work, and the whole of levels 2 to 5.

1. Adjust the levels to the playtest.
2. Refine the ledge climb.
3. Half size pictures for phones.
