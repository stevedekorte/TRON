---
title: The MCP finale in Clu's game
subtitle: Inside the MCP's tower, a ring of shield plates guards the beam. Break a way through, drive into the beam, and take its data
---

## What the player does

1. **Reach the chamber.** Clu drives through the gate under the tower's ramp into the chamber, as now. The beam comes down from the bore and narrows to a single point, the **nexus**, 3 m above the floor, then fans out again to the floor: two cones meeting tip to tip, as in the film (1:24:44, 1:26:44–46).
2. **Face the shield.** A ring of **12 shield plates** circles the beam at 11–11.6 m from its axis, 0.6–8.6 m high, each 24° wide with 6° gaps (1:24:45–50, 1:26:33–34). The MCP turns the ring to keep a living plate between Clu and the beam.
3. **Break plates.** Clu's shells break a plate in **two hits**; it is knocked outwards, tumbles and vanishes. Shells that miss the plates pass through the beam harmlessly: **Clu cannot hurt the beam.** Enemy shells are stopped by plates but don't damage them.
4. **Don't touch the plates.** Any tank that touches a living plate is destroyed: Clu's tank, and enemy tanks that follow Clu in. Circling the chamber at 17 m (the drive Astra designed) is safe; closer than about 15 m in front of a plate is not.
5. **Drive into the beam.** Once two neighbouring plates are broken, the gap (66°, about 12 m wide at the ring) is wide enough for the tank. The ring turns slowly and heavily (at most 0.4 rad/s, about 23°/s), so Clu can outflank it: circle to the gap, then drive straight in. Inside the ring (within 7.5 m of the axis) the plates can't reach the tank.
6. **The ending.** Stopping in the beam starts the data transfer, as before:
   - the ring of light panels closes round the tank, and it holds for 11 seconds;
   - the beam turns from its warm orange to **blue** over the transfer, and stays blue;
   - the existing music (entry, then afterglow), the tower-guardian clip and the ring sounds play;
   - when the transfer completes, the round is won and the victory screen follows. Taking the MCP's own beam ends the round, whatever other data remains.

## Numbers (tuning, all in one place)

`MCP_SHIELD` in `src/simulation/mcp-shield.js`:

| Setting | Value | Why |
| --- | --- | --- |
| Plates | 12, 24° each, 6° gaps | The film's ring; one broken plate leaves a 36° (about 7 m) gap, too narrow for the 7 m tank; two leave 66° |
| Radius, height | 11–11.6 m, y 0.6–8.6 m | Clear of the beam's 7 m glow; the tank's gun (about 2.3 m) hits them |
| Hits per plate | 2 | Breaking a way in takes about four shells |
| Turn rate | 0.4 rad/s, 0.8 rad/s² | Clu circling at 17 m and 22 m/s turns at 1.3 rad/s, so the player can outflank it |
| Tank contact | Footprint radius 3.5 m | The same as Clu's collision circle |

## The code

**Done (not yet committed or played):**

- `src/simulation/mcp-shield.js`, the shield's state and rules, all pure and in the tower's frame:
  - `createMcpShield(world)`: the ring for a world with the tower (null otherwise), kept as `run.mcpShield`;
  - `steerMcpShield`: turns the ring towards the living plate that can cover Clu with the least turn, with limited speed and acceleration;
  - `shieldImpact`, `shellMeetsShield`: shells against the plates (both faces of the ring, so fast shells can't tunnel through), damage and the `hit`/`shieldPlateBroken` events;
  - `touchesShield`, `updateMcpShield`: tanks touching living plates are destroyed (`shieldStrike` events); taking the MCP's beam ends the round.
- `src/simulation/run.js`: creates the shield, updates it each step after the enemy tanks, and stops shells at plates before checking enemies.
- `src/rendering/mcp-tower.js`:
  - turns the model's `MCP_Shield` node with the ring;
  - knocks broken plates away (outwards, tumbling, falling, gone after 1.6 s);
  - fades every beam material (`MCP_Beam*`, `MCP_Nexus*`, the chamber's beam materials) from its colour to blue over the transfer.
- `src/rendering/view.js`: passes the shield and the beam to the tower each frame; plate hits throw the usual surface sparks.
- `tests/unit/mcp-shield.test.js`: plate numbering and gaps; shells stopped by plates, passing gaps, broken plates and the beam; the ring turning to cover Clu within its limits; tank contact (fatal in front of a plate, safe at 17 m and inside the ring); in a run, shots never win and stopping in the beam does.

**Waiting for the model.** Astra is modelling the nexus (`MCP_Nexus`) and the ring (`MCP_Shield` with `MCP_Shield_Plate_00`–`11`) to these exact dimensions, replacing the straight column in the chamber. Then:

1. Merge it into `assets/runtime/models/mcp_tower.glb` and check that the plates' numbering and direction match the simulation (plate i at a turn of i·30° about +Y from +Z).
2. Play it in the browser:
   - break plates;
   - watch the ring turn;
   - get struck by a plate, and see an enemy tank struck;
   - drive in;
   - check the transfer, the blue beam, the music and clips, and the victory.
3. Tune the turn rate and the hits per plate from playing.

**The MCP's voice (done):** five of its lines from the film, cut from the dialogue channel into `assets/runtime/audio/mcp-*.mp3`. Each plays once per run, from an `mcpVoice` event in `mcp-shield.js`; `sound.js` plays one at a time, and a line that waits more than 6 s is dropped.

| Moment | Line |
| --- | --- |
| Clu enters the chamber (within 26 m of the axis) | "You will each be part of me, and together we will be complete." |
| Clu's first shell hits a plate | "Sark." |
| The first plate breaks | "Sark." (the second, more urgent call) |
| Two neighbouring plates are broken: a gap Clu can drive through | "Sark, all my functions are now yours. Take them." |
| A plate strikes Clu | "Your user can't help you now, my little program." (cuts in over any other line) |

The transfer stops any line still playing, so the tower-guardian clip is heard clearly.

**Driving on the plinth (done):** tanks drive up the stepped disc all round the tower and up the two ramps beside the gate.
- The ground is a formula, not a mesh search (`src/levels/mcp-plinth-ground.js`), exported by the labyrinth as `GROUND`. The world answers `groundAt`, `groundNormal` and `groundIntersection`, and its `lineOfSight` includes the plinth's rise.
- Walls replace the solid plinth:
  - a ring round the chamber (27.3–28.5 m), standing for the drum;
  - the shoulders above the gate;
  - kerbs along the ramps' sides wherever they stand more than about 1 m above the ground beside them, so tanks can't drive off.
- Tanks carry the ground's height:
  - in their muzzles, hit boxes, sensors and aim;
  - in turret contact with walls;
  - in the Recognizers' stomps.
- An unaimed shot leaves along the barrel, tilted with the hull, and shells strike the slope.
- The renderer sets tanks on the ground, tilted with it and eased over small steps (`src/rendering/ground-pose.js`). The follow camera rises with the tank and stays above the slope.
- Tests: `tests/unit/mcp-plinth.test.js`.
- This is the first use of the ground model proposed in `docs/plans/canyons/_index.md`.

**Still to write:**

- **Sound:**
  - a plate hit (the existing wall-impact sound, perhaps lower);
  - a plate breaking (a short glassy crack);
  - the ring turning (a low hum that rises with its speed);
  - a tank struck by a plate (the existing explosion).
- **Enemy tanks:**
  - keep their routes out of the ring's reach (a no-go circle of 15.5 m round the axis while plates remain), so they don't throw themselves at it;
  - let them fight Clu from the chamber's edge.
- **Low-power devices:** the ring is a few hundred triangles; check the frame time with the chamber in view.
- **Camera:** in the chamber, keep the follow camera outside the beam's glow (the red wash noted earlier) and inside the chamber's walls.

## Checks

- unit tests: the rules above, plus a tank that waits in a gap being struck when the ring turns;
- a browser test that breaks two neighbouring plates, drives in through the gap and wins;
- screenshots: the ring turning, a plate breaking, Clu struck, the transfer with the beam turning blue, the victory screen.

## Open questions

1. Should the MCP fight back in other ways (the ring speeding up as plates fall, or plates lunging outwards at a tank that lingers close)?
2. Should broken plates come back after a while, so the player has to commit?
3. Should taking the MCP's beam stay the only way to win Clu's game, or remain one of several data beams when the outer mazes are switched on?
