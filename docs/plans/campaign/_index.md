---
title: One journey through the Grid
subtitle: From the light cycle arena to the MCP in one game, changing vehicles along the way, with Bit as a guide
---

## Status

An idea to work towards, from the user (December 30, 2026). Nothing here is built or scheduled, and details are left open on purpose. The separate games stay as they are, open-ended, whatever becomes of this.

## The journey

| | Where | What the player does | How it ends |
| --- | --- | --- | --- |
| 1 | **The arena** | Rides a light cycle | Escapes through a break in the wall |
| 2 | **Out of the arena** | Gets away on the cycle, tanks in pursuit | Captures a tank |
| 3 | **The maze** | Fights and finds a way through in the tank | Captures a Recognizer |
| 4 | **The canyons** | Flies the Recognizer, with Bit pointing the way | Reaches the canyons' end and captures a solar sailer |
| 5 | **The beam** | Races the sailer along its beam | Arrives at the MCP's playa |
| 6 | **The MCP's playa** | A boss fight, still to be decided | The MCP falls |

Each vehicle is won from the enemy, and each opens a kind of country that the last one could not cross.

## Bit in the canyons

- Bit appears now and then, flies ahead and leads the Recognizer the right way, most usefully where canyons part. It stays a while and leaves, as in Clu's game: a help, not a constant arrow.
- It could say "no" at a wrong turn and "yes" at the right one.
- For this the canyons need somewhere to go: see below.
- This piece does not depend on the rest. It could come first, in RECOGNIZER as it is.

## An end to the canyons

RECOGNIZER's canyons go on for ever, so there is nothing to lead to yet. A suggestion: the **I/O tower**, now modelled from the film (`assets/source/models/io-tower`).

- Its beam rises far above the walls, as in the film's canyon shot (0:57:35), so it can be seen from a long way off and lost again behind the walls.
- The solar sailer could wait near it.
- The canyons would stay generated, different each game, with the tower always a certain distance from the start and a way there always open. Flying on for ever could remain as a choice.

## The solar sailer's ride

The user's ideas (December 30, 2026):

- **The sails set the speed.** Put them up to go faster, take them down to slow.
- **Obstacles along the beam**, passed by choosing the speed.
- **Sark's carrier** behind: outrun it, or be swallowed by it.
- **Switching beams**, as when Flynn turns the beam in the film: to shake off the carrier, or get round an obstacle. Agreed (December 30, 2026); the details are to be worked out later.

Suggestions to go with them, not decided:

- Sails take a moment to open and fold, and the sailer gains and loses speed slowly, so one has to look ahead.
- Obstacles that move with a rhythm one can read: gates that open and close, craft crossing the beam. Slowing for them lets the carrier gain, which ties the two together.
- Open sails are also wider: some gaps can only be passed with them folded, coasting.
- The carrier comes in stretches, not all the time, with quiet ones between for the view.
- Being swallowed need not be the end: it could lead on to the carrier's inside, or just back to the last junction.

There is already a model of the carrier (`assets/runtime/models/tron_1982_carrier.glb`) and of its shuttle, and pictures and clips of it in `references/film`.

## What there is, and what is missing

| Part | There is | Missing |
| --- | --- | --- |
| Arena and escape | The light cycle game; an exit tunnel and pit floor, switched off; the escape canyon, standing in Clu's game | Joining them |
| Capturing a tank | Clu can take a sleeping tank when cloaked | Doing it from a cycle, or on foot |
| The maze | Clu's game | A way out into the canyons |
| Capturing a Recognizer | Clu's game | |
| The canyons | RECOGNIZER | An end, Bit, and a way in from the maze |
| Bit as a guide | Clu's game (`src/simulation/bit-guide.js`), on the ground and up on the walls | Leading a flying Recognizer through canyons |
| Solar sailer | A model and its beam, already passing overhead as scenery (`src/rendering/solar-sailer.js`); pictures in `references/film/images/Solar Sailor` | Flying it: the sails, the beam, obstacles, Sark's carrier |
| The MCP | The tower, its shield plates and its explosion, in Clu's game | The playa, and the fight |

Related plans: [canyons, the arena exit and ground below the Grid](../canyons/index.html) (joining the places on one map) and [the MCP finale](../mcp-finale/index.html) (the fight as it is now).

## A possible order

Each step is worth having without the next.

1. An end to RECOGNIZER's canyons, and Bit to lead there.
2. A way from Clu's maze into the canyons in a captured Recognizer.
3. The solar sailer, at first as a short ride of its own.
4. The MCP's playa and its fight.
5. The arena escape and the capture of the first tank, joining the start to the rest.

## To decide

- **The boss fight**: what it is, and in which vehicle or on foot. The film's is Tron on foot with his disc against Sark, then the MCP, while Flynn jumps into the beam.
- **Who the player is.** The film's cycle and Recognizer are Flynn's, the first tank is Clu's, and the sailer carries Tron, Yori and Flynn. One made-up program for the whole journey may be simplest.
- **One map or a few.** A continuous world, or short passages such as a tunnel or the sailer's beam that hide the change from one to the next.
- **Losing.** Where one starts again after being destroyed: at the last vehicle captured, perhaps.
- **How long it takes**, and whether progress is kept between visits.
- **The choice to play a part by itself.** Suggested: yes, from the menu, as now.
- **The word "sailer"** on screen: the film's spelling is Solar Sailer.
