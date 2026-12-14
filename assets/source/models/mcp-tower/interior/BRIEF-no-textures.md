# Brief: the MCP chamber and plinth with no textures, no shimmer, and a beam that spins

`previous/` is your current build (`build_interior.py` → `mcp_interior.glb`: `MCP_Plinth`, `MCP_Nexus`, `MCP_Shield` with 12 plates), as merged into the game (`context/mcp_tower_game.glb`). The tower body above it is drawn separately (ray-cast, `context/mcp-tower-raycast.js`); don't change it.

Three problems in the game, and one new need.

## 1. No textures at all

The film's computer imagery used no texture mapping: flat-coloured, backlit polygons and lines. The game follows that. Five materials currently use image textures (copies in `textures-to-replace/`):

| Material | What the texture draws | Replace with |
| --- | --- | --- |
| `MCP_Interior_Panels` (+ emissive) | wall panels with thin glowing slots and lines | real polygons: inset panels, emissive strips as their own faces |
| `MCP_Interior_Circuit` | the chamber floor: the round inlay, the approach strip, its edge lights | polygons: floor rings, segments, inlaid light strips |
| `MCP_Interior_Flux` | vertical bright streaks on the beam | geometric flutes / bands (see 4) |
| `MCP_Nexus_Rays` | the rays of the two nexus cones | facets or ray bands as geometry, in two or three emissive materials alternating |
| `MCP_Shield_Plate` | pale lilac-white gradients with darker edges | the plate as a few faces: a pale face, darker bevelled edges (separate material) |

Rules:
- **No images, no textures, no UVs** in the output glb (`images`, `textures` and `TEXCOORD_0` absent).
- Colour comes from material colour and emission only. Per-face vertex colours (`COLOR_0`) are allowed if each face is one flat colour; no painted-on patterns.
- Keep the look you had: the same palette, glow and layout, just built from polygons. Fewer, bolder shapes are better than many fine ones.

## 2. The plinth, ramps and approach shimmer at a distance

See `game/base-150m-a.png` and `-b.png` (two frames 0.7 m apart, 150 m away), and `game/disc-close.png` and `game/ramp-close.png` (close up). The stepped disc and the ramps carry hundreds of narrow radial slats and dark gaps, and the ramps fine lengthwise stripes. Beyond about 60 m they are narrower than a pixel, and they flicker heavily as the camera moves.

- **Rebuild those surfaces with fewer, wider features**: no stripe, slat, gap or line narrower than **1.0 m** on the disc, the ramps and anything outside the chamber; about a quarter as many radial divisions as now, or fewer. The disc's concentric steps and the red accent lines can stay, but at least 0.35 m wide.
- Put the remaining fine detail (lines, grooves, accent strips, light strips) in **their own materials named `MCP_Detail_<something>`**, separate from the surfaces they sit on. The game fades `MCP_Detail_*` materials into the surface colour with distance, so name in `NOTES.md` which surface material each detail material sits on.
- Chamber interiors can be finer (seen up close), but no detail under 0.15 m.

## 3. No coplanar or overlapping faces

The game's maze floor is at **y = 0** and covers the whole site, including under the chamber.
- **Chamber floor top at y = 0.03**; anything inlaid on it at least 0.02 above it (so at y ≥ 0.05) — never coplanar with the floor or with each other.
- Any surface flush on another anywhere: at least 0.02 apart, or cut out of the surface under it.
- Nothing of yours lies at exactly y = 0 except the undersides of solids.

## 4. The beam spins (new)

In the film the beam in the chamber turns rapidly about its axis. The game will spin it.
- Put **every part of the beam inside the chamber** (the column below the ceiling bore at y ≈ 10.5 and up into the bore as far as you modelled it, the core, flux and halo layers, and the nexus cones) under one new node **`MCP_Beam_Spin`**, at the origin with no rotation, spun about +Y by the game.
  - Keep **`MCP_Nexus`** (as a child of `MCP_Beam_Spin`) and the empty **`MCP_Nexus_Point`** at (0, 3.0, 0) (a child of the spin node is fine).
- The beam must **look different as it turns**: flutes, ribs or alternating bright and darker emissive bands as geometry, not rotationally smooth. About 12–24 bands round the column and the cones; the rays of the cones line up with the column's flutes.
- Materials on the beam keep names starting `MCP_Beam`, `MCP_Nexus` or `MCP_Interior_Core/Flux/Halo` (the game turns them blue at the end).
- The chamber's other parts stay in `MCP_Plinth`.

## Unchanged

- The frame (metres, +Y up, axis at the origin, gate towards +Z) and all dimensions: the nexus point, the cones (radius 7 at y = 0 and y = 10.5), the shield (12 plates, 24° each with 6° gaps, inner radius 11.0, 0.6 thick, y 0.6–8.6, plate 00 on +Z, numbered anticlockwise from above, each origin at the plate centre facing out, all sharing one mesh), and `collision.json` (unless the rebuild changes the solids; then update it).
- Node names: `MCP_Plinth`, `MCP_Beam_Spin` > `MCP_Nexus`, `MCP_Nexus_Point`, `MCP_Shield` > `MCP_Shield_Plate_00`…`11`.
- Architecture only: no figures, faces or characters (the frames in `reference/` show some; ignore them).
- Triangle budget: under 25,000 for everything here; fewer is better.

Work only inside this folder. Blender 4.2 is at `/Applications/Blender.app/Contents/MacOS/Blender` (EEVEE with the GPU works here). `./render.sh` renders the ray-cast tower with headless Chrome as before.

## Output

- `build_interior.py` (deterministic) → `mcp_interior.glb`, same frame, with the nodes above.
- `collision.json` (updated only if the solids change).
- `NOTES.md`: the node structure; materials, including each `MCP_Detail_*` material and the surface it sits on; triangle counts; what replaced each texture.
- A check script's output in `NOTES.md` confirming: no images, textures or UVs; no coplanar overlapping faces between different meshes or materials; nothing at y = 0 except solid undersides; and the narrowest feature outside the chamber.
- `renders/` at 1280×720:
  - the chamber from the gate at tank eye height (3 m);
  - the floor and the beam's foot close up;
  - the plinth and ramps from 150 m at 12 m high, **without anti-aliasing**, two frames 0.7 m apart (as in `game/base-150m-*.png`), to show they hold steady;
  - the beam with `MCP_Beam_Spin` turned by 0°, 7.5° and 15°, to show the turn reads;
  - the shield plates close up.
