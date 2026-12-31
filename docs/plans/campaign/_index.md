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
| 3 | **The maze** | Fights through in the tank to a wrecked Recognizer at its center | Brings the Recognizer back to life |
| 4 | **The canyons** | Flies the Recognizer, with Bit pointing the way | Goes over the great cliff at their end and comes down for good |
| 5 | **The I/O tower** | On foot, finds a disc and turns the tower from red to blue | Boards the solar sailer that this frees |
| 6 | **The beam** | Races the sailer along its beam, Sark's carrier behind | Reaches the playa, if flown with care; or the carrier swallows it |
| 7 | **The carrier**, only if caught | Slips through it on foot, unseen | Stows away on its shuttle |
| 8 | **The MCP's playa** | Fights Sark on foot with a disc, then the MCP, with Bit's help | The MCP falls |

Each ride is won from the enemy, and each opens a kind of country that the last one could not cross.

## Bit in the canyons

- Bit appears now and then, flies ahead and leads the Recognizer the right way, most usefully where canyons part. It stays a while and leaves, as in Clu's game: a help, not a constant arrow.
- It could say "no" at a wrong turn and "yes" at the right one.
- For this the canyons need somewhere to go: see below.
- This piece does not depend on the rest. It could come first, in RECOGNIZER as it is.

## The wrecked Recognizer

Agreed (December 30, 2026): it takes the MCP's place at the center of Clu's maze. In the film (0:52:30 to 0:55:30) Flynn finds one in ruins, among fallen blocks, and it comes together again round him.

- It lies in pieces. Something has to be gathered to bring it back: energy or missing parts, in different places each game.
- The player leaves the tank and climbs in. RECOGNIZER's opening, where it assembles itself, plays with its music. It can also hide the change from one game's world to the other.
- Other Recognizers can still be stolen as now, but only this one leads out.
- **Finding the way out** (the user's ideas, December 30, 2026), once it flies:
  - it rises **above the maze's walls**, as the enemy's do. A stolen one in Clu's game already can, up to 70 m above them (`ceilingAboveWalls` in `src/simulation/recognizer-pilot.js`);
  - from up there the **I/O tower's beam** stands on the horizon, over the canyons. From the ground the walls hide it, so rising is what shows the way;
  - **Bit** encourages the player in the right direction: a "yes" when turning towards the beam, a "no" when flying off, and going ahead now and then.
- The MCP stays in Clu's game until the end below can be played.

## How high a Recognizer can fly

The user's idea (December 30, 2026): its greatest height is **measured from the ground beneath it**, not from a fixed level. That keeps it between the canyons' walls, and makes steps and ramps useful: from higher ground it reaches higher.

As it is now, both limits are fixed levels:

| | Walls | Limit |
| --- | --- | --- |
| Clu's maze | 54 m | Soles 70 m above the wall tops, 124 m above the floor |
| RECOGNIZER's canyons | Crests at about 44 m | The craft's center at 38 m, so just under the crests |

- One limit for both has to clear the maze's walls, so about **65 m** under the soles. That would also clear the canyons' walls as they are, so on the way to the tower these have to be higher, or their floor lower: some 90 to 100 m from floor to crest.
- **Ways up.** There are ledges in the canyons already, at 15 m and at 24 to 29 m. From the higher ones, 65 m more would just reach over a 90 m wall: a short cut for those who find it, or a look at the tower's beam. The heights of ledges and walls decide where this can be done, so it can be planned.

Suggestions, not decided:

- What counts as ground is what could be stood on: floors, ledges, ramps, bridges, broad roofs. Not the tops of thin walls, or crossing one would lift the limit by its whole height.
- When the ground drops away the craft sinks gently to its new limit, not at once, so it can glide out from an edge and cross to something it could not have climbed to.
- The enemy's Recognizers keep to the same rule, so ground too low for the player is too low for them.
- A sign of nearing the limit: the climb slowing softly, with a change in its sound, not a hard stop.

## The great drop

The user's idea (December 30, 2026): the canyon run ends as in the film, where the Recognizer goes over an enormous cliff and bottoms out at the end.

In the film (1:00:41 to 1:01:21) it tips out of the narrow canyon and falls along the wall into a huge round bowl with stepped sides, the craft tiny in it (1:00:53). It levels out low over the floor, bumps on (1:01:02 to 1:01:18), and collapses there. Flynn gets out among people, in the city of the I/O tower, whose round court and red beam are seen at 0:59:45.

- **It follows from the height rule above.** The ground goes, and the craft goes down with it, the player steering but not able to stay up.
- Suggested: a long fall, some 300 to 500 m, close along the wall, the speed building and the music with it; Bit saying "no" over and over; the tower's red beam rising from the bowl ahead.
- **Bottoming out** is the player's: pulling up in time skims the floor, too late scrapes it. Either way the craft is spent, slides, and falls apart on the floor. No failing here, only a better or a worse landing.
- The Recognizer is left behind, so there is nothing to explain about why the next part is not flown.

## The I/O tower, at the canyons' end

RECOGNIZER's canyons go on for ever, so there is nothing to lead to yet. Agreed (December 30, 2026): they end at the **I/O tower**, where Flynn's flight leads in the film too. It is modelled already (`assets/source/models/io-tower`).

- It is **red, and has to be turned blue**: the user's idea. The film shows its beam both ways, red at 0:57:00 and blue at 0:59:00.
- Its beam rises far above the walls (0:57:35), so it can be seen from a long way off, even from above the maze, and lost again behind them down in the canyons.
- **From the drop to the sailer**, suggested: it stands in the bowl where the Recognizer comes down, so the player walks to it from the wreck.
  - A **disc** is found here, and this is where it is learned: a few red points of power round the tower, each turning a part of it blue when hit, and a guard or two.
  - When the last is hit the beam turns blue and carries the **solar sailer**, which comes down to the tower's top or lies docked beside it. The player boards, and it leaves along that beam.
- Everyone then has used the disc before Sark, by whichever way they reach the playa.
- The canyons would stay generated, different each game, with the tower always a certain distance from the start and a way there always open. Flying on for ever could remain as a choice.

## The solar sailer's ride

The user's ideas (December 30, 2026):

- **The sails set the speed.** Put them up to go faster, take them down to slow.
- **Obstacles along the beam**, passed by choosing the speed.
- **Sark's carrier** behind: get away from it, or be swallowed by it.
- **Two ways to the playa.** A careful pilot takes the sailer all the way there. One who is caught goes on through the carrier: see below.
- **Switching beams**, as when Flynn turns the beam in the film: to shake off the carrier, or get round an obstacle. Agreed (December 30, 2026); the details are to be worked out later.

Suggestions to go with them, not decided:

- Sails take a moment to open and fold, and the sailer gains and loses speed slowly, so one has to look ahead.
- Obstacles that move with a rhythm one can read: gates that open and close, craft crossing the beam. Slowing for them lets the carrier gain, which ties the two together.
- Open sails are also wider: some gaps can only be passed with them folded, coasting.
- The carrier comes in stretches, not all the time, with quiet ones between for the view.
- Being caught is another way on, not a loss. The sooner it happens, the more guards could be aboard.
- Arriving in the sailer could be worth something: the player lands where they choose, say, or with all their strength, while the shuttle comes down close to Sark.

## Aboard Sark's carrier

The user's idea (December 30, 2026), from the film: the carrier swallows the sailer, and Tron stows away on the shuttle that goes down to the MCP (about 1:19:50 to 1:21:30). It is not the only way to the playa: a sailer flown with care gets there without it.

Suggestions, not decided:

- **On foot, and unseen**, a quiet stretch between the race and the fight. From the wrecked sailer to the hangar, past guards whose looking can be read, with places to hide.
- **The disc appears here.** One guard at a time, a throw and its return: the player learns throwing, blocking and jumping before Sark. A missed throw is also heard.
- **The shuttle leaves by itself.** Reach it before it goes, cling to its outside, and keep out of sight as guards pass.
- **The ride down** shows the playa, its glowing cracks and the MCP's tower from above, then the player drops off near the plates.
- Being caught puts the player back a little way, not at the start of the ride.
- Bit could hide with the player, and say "no" when a guard is about to turn.

There is already a model of the carrier (`assets/runtime/models/tron_1982_carrier.glb`) and of its shuttle, and pictures and clips of it in `references/film`. The carrier's inside has not been made.

## The end: Sark, then the MCP

Agreed as worth a try (December 30, 2026). The user's idea: the player gets an open gap to attack the MCP with a disc, as Tron does. Nobody plays Flynn here, so **Bit takes his place** and dives into the beam.

In the film (1:23:30 to 1:27) Tron and Sark duel with discs on big slate-blue plates, the cracks between them glowing orange from far below. Sark falls, the MCP gives him its power and he rises as a giant. Flynn falls into the beam (1:26:12), the MCP's face turns from orange to blue, Sark falters, and Tron throws (1:26:35).

1. **Sark.** A disc duel across the plates. The disc is weapon and shield both: once thrown, there is nothing to block with until it is back. One steps freely on a plate but must jump to the next, and in the air can neither block nor turn.
2. **Giant Sark.** Discs hardly hurt him. The player keeps moving as he stamps and breaks the plates. Behind him the shield's panels circle the MCP, their openings too brief for a disc.
3. **The gap.** The disc can knock out the points that feed the shield, each slowing it a little. When the last is gone Bit says "yes" and flies into the beam; the MCP's face flickers and the gaps stay open longer. One throw has to go through, past Sark. A miss means surviving until the disc returns.

### A guard at the playa's edge

Agreed (December 30, 2026). One who arrives by the sailer has not been through the carrier. If the disc is first found at the I/O tower (see above) this is a reminder rather than a first lesson. A single guard waits where the plates begin, to learn throwing, blocking and jumping on before Sark. One who came by the shuttle may pass quickly, or not meet the guard at all.

### Attacking the MCP with the disc

- **The shield** is the ring already made for Clu's game: 12 plates round the beam with gaps between them (`src/simulation/mcp-shield.js`). Clu's shells break plates; a disc does not. It rings on the plate, light spreading in circles (1:24:47), and comes back.
- **The way in is a gap, and the moment.** The throw takes time to arrive, so one aims at where a gap will be. Turning too fast at first, the ring slows with each feeding point knocked out, and falters when Bit is in the beam.
- **Where to hit**: the base of the beam, behind the plates. In the film the MCP's face is washed out as the disc goes in (1:26:37 to 1:26:42).
- **One hit ends it.** The skill is in making the opening and in the timing, not in wearing down a bar.
- **It fights back** with giant Sark, and by turning a plate towards the player, as it does now towards Clu. Moving to another slab before throwing gets round it.
- **What one sees**: the orange face turns blue and breaks up, Sark stops where he stands, then the explosion, and the blue spreads over the plates.

### Other notes

- **Before Sark is beaten** the MCP can be tried, but the shield is too fast: the disc bounces off, and Sark attacks while the player has no block.
- **After the hit** giant Sark collapses and the tower's explosion follows, as already made. Bit could fly out of the wreckage.
- Another floor for a duel, from the ring game (0:39 to 0:42): rings that go out where a shot lands, so the room to stand shrinks.

Not decided: whether a well-timed block sends the disc back at the thrower; whether a fall into a gap ends the fight or costs a hit; how the feeding points look and where they are.

A first playable test of the duel is made (December 30, 2026; kept out of the repository with the other character tests): slabs with real gaps, throwing, blocking, dodging and jumping, a computer Sark. Its cracked floor is approved by the user. How it plays is still to be judged. Sark is a filmed figure on a flat panel that turns to the player, not a 3D model.

## What there is, and what is missing

| Part | There is | Missing |
| --- | --- | --- |
| Arena and escape | The light cycle game; an exit tunnel and pit floor, switched off; the escape canyon, standing in Clu's game | Joining them |
| Capturing a tank | Clu can take a sleeping tank when cloaked | Doing it from a cycle, or on foot |
| The maze | Clu's game | A way out into the canyons |
| The wrecked Recognizer | The assembly and its music, as RECOGNIZER's opening; stealing whole ones, in Clu's game | The wreck, what to gather, climbing in; the tower's beam on the horizon, and Bit pointing to it |
| The canyons | RECOGNIZER | An end, Bit, and a way in from the maze |
| The great drop | | The cliff, the bowl, and the landing |
| The I/O tower | The model; throwing a disc, in the duel's test | The place round it, guards, power points, turning from red to blue |
| Bit as a guide | Clu's game (`src/simulation/bit-guide.js`), on the ground and up on the walls | Leading a flying Recognizer through canyons |
| Solar sailer | A model and its beam, already passing overhead as scenery (`src/rendering/solar-sailer.js`); pictures in `references/film/images/Solar Sailor` | Flying it: the sails, the beam, obstacles, Sark's carrier |
| Sark's carrier | Models of the carrier and its shuttle | Its inside, guards, moving about on foot, the shuttle's ride |
| The MCP | The tower, its shield plates and its explosion, in Clu's game; a filmed Sark who throws, in tests only | The playa, the duel, giant Sark, a shield that slows, Bit's dive |

Related plans: [canyons, the arena exit and ground below the Grid](../canyons/index.html) (joining the places on one map) and [the MCP finale](../mcp-finale/index.html) (the fight as it is now).

## A possible order

Each step is worth having without the next.

1. In RECOGNIZER: the height rule, deeper canyons, Bit leading towards the beam, and the great drop as the end, with the I/O tower standing in the bowl.
2. The wrecked Recognizer in Clu's maze, leading into the canyons.
3. The duel with Sark, then the MCP: the test is begun.
4. The I/O tower on foot, using what the duel has taught.
5. The solar sailer, at first as a short ride of its own, from the I/O tower to the playa.
6. The carrier and the shuttle, as the other way there. Until then, being caught just goes back to the last junction.
7. The arena escape and the capture of the first tank, joining the start to the rest.

## To decide

- **The boss fight's details**: see the end, above.
- **Who the player is.** The film's cycle and Recognizer are Flynn's, the first tank is Clu's, and the sailer carries Tron, Yori and Flynn. One made-up program for the whole journey may be simplest.
- **One map or a few.** A continuous world, or short passages such as a tunnel or the sailer's beam that hide the change from one to the next.
- **Losing.** Where one starts again after being destroyed: at the last vehicle captured, perhaps.
- **How long it takes**, and whether progress is kept between visits.
- **The choice to play a part by itself.** Suggested: yes, from the menu, as now.
- **The word "sailer"** on screen: the film's spelling is Solar Sailer.
