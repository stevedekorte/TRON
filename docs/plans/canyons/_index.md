---
title: Canyons, the arena exit and ground below the Grid
subtitle: How the film-matched canyons and the cycle arena's exit route could join the game on one map, with ground that can drop below the flat Grid
---

## Where it stands

The game's ground is one flat plane at y = 0. Several things now exist as separate pieces, each in its own coordinates:

| Piece | Where | What it is | Heights |
| --- | --- | --- | --- |
| **Exit tunnel and pit floor** | `shared/simulation/outside-route.js`, `src/rendering/exit-tunnel.js`; off by default (`EXIT_ROUTE.enabled`, `?outsideScene=1`) | Cycles leave through a crack in the gold team's arena wall into a 22 m wide tunnel, then through a 9 × 15 m doorway onto the walled pit floor (640 × 480 m, 25 m square pits), and out through a second doorway in its far wall | Floor at 0; pits 2.5 m deep, where cycles already fall (`pitFall` in `shared/simulation/cycle-road.js`) |
| **Canyon escape** | `assets/source/models/canyon-escape/` (research model) | The film's escape route after the arena (0:44:51–0:47:02): corridor, tank canyon, open court, a row of wells, the cliff plateau over a lower grid, the ledge, the sloped block and the long wall; a 1.16 km route, roads at least 12 m wide | Road at 0, walls 26–62 m high, wells 6 m deep, **lower grid 25 m below** |
| **Recognizer canyon** | `assets/source/models/recognizer-canyon/` (research model) | The film's Recognizer flight (0:54–0:57): round pit, passage, slab plain and a straight canyon 1,600 m long and 45.6 m wide at its narrowest | Floor at 0, crest at +44 m; the pit floor at −14 m |
| **Maze field** | `src/levels/*`, `src/levels/maze-world.js` | Clu's game: four outer mazes and the central labyrinth with the MCP's tower | All at 0; walls 54 m (each wall can now have its own height) |

The canyon models were built as research, not for the game. This plan is how they could join it.

## Direction (December 27)

The user wants the Recognizer canyon later, not now, and as **a big landscape of its own**: the first canyon in the game was one small piece and needs much more developing. So the next step here is a landscape plan (extent, several canyons and plains, what there is to do in it), not placing another single model.

A first trial of that landscape is the endless canyon, generated as the player flies (RECOGNIZER on the main menu, `endless-canyon.html`; see the main plan, December 27).

## Decisions (December 13)

- **Solo only.** The canyons and the outdoor region are for the solo game. Multiplayer stays in the cycle arena: riders who escape there are still derezzed, as now.
- **No scene switch: one continuous solo map.**
  - Solo cycles already ride on outside the arena after a breach, in the arena's own coordinates.
  - The exit tunnel and pit floor are already placed in those coordinates.
  - So the outdoor region extends the arena's map rather than loading a separate scene. A rider goes from the arena, through the crack, into the canyons with no cut or loading pause, as in the film.
  - The pieces load in the background during a solo race (dynamic imports, as the exit route does now), so the arena's start time doesn't change.
- **Clu's maze field keeps its own map** for now. Joining it to the arena's map can come later, through the canyon escape's exit onto the open Grid.
- **The escape route is for light cycles**, as in the film. Tanks appear in it only as enemies, so the 9 m doorway needs no widening and no player drives a tank there.
- **The Recognizer canyon is a sunken trench that vehicles can drive into**, not a flight-only space. Recognizers fly in it too.
- **Big drops are fatal.** A tank or cycle that goes over the cliff, into the lower grid or into a well is destroyed, as cycles are in the pit floor's pits now. There is no landing with damage.

## Later the same day: the escape canyon in Clu's game (built)

The player asked to drive the tank through the canyons, so the escape canyon now also stands in Clu's game, on its own map. This changes two of the decisions above for that game only. The cycle plan above is unchanged.

**Placement.** The canyon sits on the open Grid, east of Clu's start and south of the labyrinth (`CANYON_SITE` in `src/levels/scenario.js`). It is clear of the mazes with or without the outer mazes, and clear of the cycle arena.

**The pit.**
- The canyon stands as a mesa in a pit cut into the Grid, 48 m deep (`src/levels/canyon-escape.js`).
- Its roads are level with the Grid. The corridor's open end and the long wall's exit meet the pit's edge, so the tank drives in and out at grade.
- The lower grid is 25 m down, the triangular shelf 8.5 m.
- The wells are narrower than a tank, which bridges them.

**Collision and ground.**
- The geometry is ported from Astra's build script.
- Walls join the world as hidden walls through a new "features" list in `src/levels/maze-world.js`: features have walls and ground, but no patrols, beams or pads.
- The ground uses the same `groundAt` as the MCP's plinth.

**Falls are fatal** (`src/simulation/falls.js`).
- A tank whose centre goes over a drop keeps its heading and speed and falls under gravity. It is destroyed where it lands, with the usual explosion; the magenta cliff-fall effect below is still to do.
- Enemy tanks won't drive within 4 m of an edge.

**Drawing.**
- Astra's model, copied unchanged to `assets/runtime/models/canyon_escape.glb`.
- `src/rendering/canyon-escape.js` restyles it in the mazes' wall and roof colours with their edge lines, and gives the roads the Grid's lines.
- That module also adds foundations down to the pit floor, the pit's floor and walls. `src/rendering/world.js` cuts the Grid floor away over the pit.

**Tests:** `tests/unit/canyon-escape.test.js` drives the whole route without falling, drives off the ledge, and checks shells over the pit.

## The idea: one datum, things stand on it or are cut into it

Keep **y = 0 as the Grid's datum**, the plain that most of the game drives on. Every piece either **stands on** the datum (maze walls, the tower, the canyon escape's walls) or is **cut into** it (pits, wells, the lower grid, a sunken canyon). Seen from the plain, a sunken canyon is a slot in the floor with a rim. From inside, its sides are walls rising to the rim.

- **Canyon escape** already fits. Its road is at 0, so it sits on the datum, and its lower grid becomes a 25 m deep sunken area below the cliff.
- **Recognizer canyon**: sink the 1,600 m straight so its 44 m crest is flush with the datum. It becomes a long trench in the Grid, as it reads in the film's overhead shots. Its floor is at −44 and the pit's floor at −58. The slab plain becomes a terraced descent into the trench, the natural way down.
- **Exit route** already fits: the tunnel, pit floor and pits are at 0 and below.

## How the pieces could connect

One continuous outdoor region, following the film's order:

1. **Arena → tunnel → pit floor**, as now.
2. **Pit floor's far doorway → canyon escape.** The canyon model starts at "the open end of the arena corridor" at its origin. Place that origin at the far doorway, so riders leave the pit floor straight into the corridor, then the tank canyon, the cliff and the ledge.
3. **Canyon escape's exit → the open Grid.** Its exit near (508, 0, −141) opens onto the plain at grade, on the arena side of the maze field.
4. **Recognizer canyon as a trench between the arena and the maze field.** Recognizers patrol it, and its terraced end lets vehicles drive down into it. It is a sunken shortcut or hazard between the two regions.

Each piece keeps its own local coordinates and is placed with a transform in the **arena's coordinates** (arena-local metres, as `outside-route.js` uses): position, heading and level, like the maze instances in `maze-world.js`. One new file holds the map, for example `shared/simulation/outlands.js`, growing out of `outside-route.js`. Each piece declares **ports**: where a road leaves it, with position, heading, width and floor height. A layout check confirms that every connected pair of ports meets within a few centimetres, at the same height and with compatible widths.

**Widths to reconcile:**
- The tunnel's doorway is **9 m**: fine for cycles, tight for a 7 m tank.
- The canyon escape's narrowest road is 12 m, and the Recognizer canyon's is 45.6 m.
- Decide which vehicles use which route (see the open questions). The film's escape is a cycle route, with tanks as the enemy inside it.

## What changes in the engine

The flat plane is assumed in many places. Each needs a small, explicit model instead of "y = 0".

### 1. A ground model (solo only)
- `groundAt(x, s)` returns the floor height, the level, and the slope where there is a ramp.
- It is built from the placed pieces as **regions**: polygons at a height, planar ramps between heights, and holes.
- One flat datum everywhere except where a piece says otherwise, so the arena and the maze field need no data.
- It lives beside the cycles' road physics in `shared/simulation/`, because solo races run that code in the browser. It is used only when the session's outdoor setting is on, as the exit route's `outsideRoute` setting is now. The multiplayer server never turns it on, so multiplayer is unchanged.
- Pure data and fast lookups (a coarse grid index over the regions), like the existing wall index.

### 2. Walls become prisms with a base and a top
- Walls now have their own height (added for the shuttle pad). Extend that to a **base and a top**, so a sunken canyon's side is a wall from its floor up to the rim.
- `wallIntersection`, sight lines and shots then work in 3D. A shot from the rim into the trench is blocked by the near rim edge but not by the far wall's top.

### 3. Vehicles carry a height and a level
- **Tanks and cycles** follow `groundAt` under them.
  - Slopes up to a limit are drivable; that is what ramps are.
  - A drop larger than a small step becomes a **fatal fall**: the vehicle keeps its heading and speed, drops under gravity and explodes where it lands. This is the cycles' existing pit fall, extended to tanks and to every drop.
  - From below, a rim is a wall.
- **Recognizers and the carrier's shuttle** fly at heights above the local ground, or below the datum inside the trench.
- **Projectiles** hit the floor at the local ground height.

### 4. Routing
- Ground routing is a 2D lattice today. Give each cell a **level**.
- Links join cells on the same level or along a ramp. Drops are never links, because falls are fatal: the AI keeps its tanks back from rims.
- The tank canyon's waiting tanks and the cliff-top tanks firing down (film, 0:45:44–0:46:37) need exactly this.

### 5. Rendering
- **Floor:** the endless floor plane (`src/rendering/world.js`, 40 km) must have holes where pieces are cut in.
  - Cheapest: a top-down hole mask texture over the cut regions, about 1 m per pixel, with the floor shader discarding inside it.
  - The pieces draw their own floors, sides and lower grids.
  - Grid lines on lower floors align with the datum's grid.
- **Shadows:** the projected floor shadows and the diffuse ground shadows assume one plane.
  - First step: keep them on the datum and give each sunken floor its own receiver at its height.
  - Wall-on-wall shadows inside a canyon can be precomputed, as on the pit floor.
- **Fog and haze:** the maze's "canyon enclosure" haze (`canyonEnclosure`) already darkens enclosed corridors. Drive it from depth below the rim as well.
- **Cameras:** the follow cameras need to collide with rims and canyon sides, like the exit route's camera boxes, generalised to prisms. The aerial view and the map draw lower levels darker.

### 6. Materials and look
- The canyon GLBs name their materials as shader hooks: `Canyon_Wall`, `Canyon_Top`, `Canyon_Floor`, `Canyon_Notch`, `Canyon_Stripe`, and the `RCanyon_*` set.
- Their notes give the patterns: a 4 m grid, joints every 64 m, and the paired slashes on the long wall.
- Map these onto the game's wall shading and edge lines so the pieces match the mazes and the arena, rather than keeping the preview shaders.

## A tank falling off the cliff (planned, not now)

In the film, the tanks push the cycles at the cliff's edge and one tank goes over (0:46:27–0:46:38; frames in `~/Movies/TRON movie/frames/cliff-fall/`, outside the repository):

1. **The tip (0:46:27–0:46:33).** Seen from straight above, the tank sits on the projecting end of the plateau, tilts over the edge and slides off.
2. **The fall (0:46:34–0:46:37.9).** Still seen from above, the tank drops away from the camera towards the lower grid, rotating until it is nose-down. It shrinks and turns, showing its pale underside and back.
3. **The impact (about 0:46:38).** The striking effect:
   - the whole tank becomes a **flat, glowing magenta-pink silhouette**, with no shading or detail, only its outline;
   - a **soft white-violet halo** spreads around it, and a small sharp spark flies off one side;
   - the **grid floor around it lights up purple**.

   The film cuts away within a few frames, so how it ends isn't shown. A short fade or derez is ours to design.

Earlier in the same scene (0:46:31) two tanks collide with a spiky white flash. The cockpit shots then break up into radial white-blue streaks and blocky noise. A separate, optional effect for a hit tank's camera view.

**How we'd build it (phase 4, with the fatal falls):**
- **Fall:** the existing fatal-fall motion, keeping heading and speed under gravity. Add a pitch-over: the tank rotates nose-down about its front edge as it leaves the rim, as in the film. Physics isn't needed; a scripted curve from the speed at the rim is enough.
- **Impact silhouette:** when it reaches the lower floor, swap every tank material for one unlit emissive magenta (about #ff5fd0, tuned against the film frame), so the tank reads as a flat glowing shape.
  - Draw it with the game's existing glow (bloom) and an additive halo billboard behind it, sized about 1.5 times the tank.
  - Add one short spark streak, like the serrated flash in `src/rendering/blast.js`.
- **Floor light:** a soft purple pool on the lower floor at the impact point, fading over about 1 s. The same idea as the data beam's pool glow.
- **End:** hold about 0.3 s, then fade the silhouette and halo over about 0.6 s, or hand over to the existing tank breakup (`src/rendering/breakup.js`) with the pieces tinted magenta. To be chosen in review.
- **Sound:** the existing tank explosion, maybe pitched down and with more echo for the canyon.
- **Where it applies:** any tank that falls to its death. Start with the cliff over the lower grid; the wells and the Recognizer trench reuse it.
- **Checks:**
  - a development switch that pushes a tank off the cliff on demand;
  - frame-by-frame captures of the tip, the fall and the impact, compared with the film frames (kept outside the repository);
  - on low-power devices, the halo without bloom.

## Phases

Each phase sits behind a switch that is off by default, like `EXIT_ROUTE.enabled`, so nothing changes for players until a phase is ready.

1. **Map and ports.**
   - Place the four pieces with transforms and declare their ports.
   - Add a layout check (unit test) that ports meet.
   - Add a development page showing the whole region from above and at the joins.
   - No driving yet. This settles the layout and the widths.
2. **Ground model and floor holes.**
   - `groundAt` with unit tests.
   - Walls with a base and top; sight and shots in 3D.
   - The floor's hole mask.
   - The canyon escape rendered at its site, so you can fly the free camera through it.
3. **Cycles on multi-level ground.**
   - Ride from the arena through the tunnel and the pit floor into the canyon escape and out onto the Grid.
   - Falls from the cliff and into the wells.
   - Follow-camera collision.
   - A browser ride test, like `tests/browser/outside-route-ride.mjs`.
4. **Enemy tanks on multi-level ground.**
   - Height, ramps, fatal falls and per-level routing for the enemy tanks; no player tank here.
   - Enemy tanks waiting in the tank canyon and firing down from the cliff, as in the film, against a solo rider.
   - The cliff-fall effect for a tank that goes over the edge (see above).
5. **The sunken Recognizer canyon.**
   - Cut into the datum, with the terraced descent as its ramp, so a solo rider can ride down into the trench.
   - Recognizers fly in it.
   - Haze by depth.
6. **Polish.**
   - Shadows on lower floors, low-power devices, frame time.
   - Confirm multiplayer is unchanged: the server and multiplayer clients never load the outdoor region.
   - Sound reflections in canyons, if wanted.

**Checks throughout:**
- unit tests for the ground model, ports, falls and routing;
- the downward-ray clearance check the canyon notes describe, run on the placed map;
- browser rides through every join;
- screenshots at each join and from above.

## Risks

- **Many hidden y = 0 assumptions.** Floor, shadows, sight, shots, routing, cameras, effects and sound all assume a flat floor. Phase 2 should list them before changing anything.
- **Routing cost.** Levels multiply the lattice, and the route tests already needed the game's 8 m cells.
- **Film scale versus play.** The canyon widths come from film estimates. They suit cycles; enemy tanks need room to turn in the tank canyon and on the cliff. Ports and the layout check make this visible early.
- **Performance.** The pieces are small (800 triangles for the canyon escape, about 1,000 for the Recognizer canyon), but extra shadow receivers and floor holes cost frame time on low-power devices.
- **Keeping multiplayer untouched.** The outdoor code shares files with the multiplayer server's cycle simulation. Everything new must be off unless the solo session turns it on, and a unit test should run a multiplayer race step with and without the new modules to show identical results.

## Open questions

All answered on December 13 (see Decisions). The order follows from them: the solo cycle escape first (phases 1–3), then the enemy tanks in the canyons (phase 4), then the Recognizer trench (phase 5).
