# MCP tower interior

Drive from +Z toward −Z on **y = 0**. The split ramp frames the beam from the courtyard. Stop at **(x, z) = (0, 0)** inside the continuous warm floor ring. The beam has a **7 m trigger radius** and is traversable.

[Courtyard](renders/courtyard.png) · [Oblique view](renders/quarter.png) · [Approach](renders/approach.png) · [Inside the gate](renders/driving.png) · [Chamber](renders/chamber.png) · [Looking up](renders/up.png) · [At the stop](renders/stop.png) · [Ground plan](renders/plan.png)

## Layout

| Feature | Dimensions and placement |
| --- | --- |
| Plinth | 70 m outer radius, four stepped terraces, 25.5 m drum radius, 15.44 m upper lip |
| Open cut | 40.64 m wide at z = 66.99, tapering toward the gate |
| Covered gate | Centred at (0, 34.5), 25.2 m wide and 10.55 m high at the narrowest point |
| Chamber | 54.38 m across opposite flats at floor level, 50.20 m across at the spring of the vault |
| Beam | 14 m stop circle, translucent filaments around a 4.6 m radius core that brightens with height |
| Shaft | Sixteen ribs, a 19.85 m radius liner and stepped rings narrowing to a 9.94 m radius opening at y = 51.4 |

The terraces are too shallow to roof the whole drive. I split the striped causeway along the driving line, leaving a short bridge at its high end. The two sloped strips are solid shoulders. The approach needs no turn or change of elevation.

The floor extends beneath the innermost terrace to leave 20.19 m between the stop circle and the nearest wall at ground level. A perimeter shelf rises from y = 6.56 to 7.16 over the outer 2.1 m of the room. It fits the chamber beneath the original drum and lies outside the tank centre's reach. The unobstructed central room is 50.20 m wide through y = 10.55. A circular drive at 17 m radius keeps the entire 3.5 m collision disc clear of the shelf, walls and beam.

The radial floor joints, guide strips, wall lights and ramp stripes are embedded textures. The ribs echo the spacing of the sixteen exterior fins. The beam shell transmits the view of a parked vehicle and the core is one-sided so the camera can see out from the stop point.

## Integration

- Load the single `MCP_Plinth` node in [mcp_interior.glb](mcp_interior.glb) in place of the old plinth. Keep its identity transform. Dimensions are metres with +Y up. Keep the existing `MCP_Beam` and `MCP_Beam_Pole`. The new column meets the white core at y = 66. The pole starts at y = 62.
- The patterned floor is exactly at y = 0. If the host courtyard extends under it, give the courtyard material positive polygon offset as in [render.js](render.js), or give `MCP_Interior_Circuit` negative polygon offset. This avoids depth flicker without a physical step.
- [collision.json](collision.json) contains 26 convex wedges and two convex ramp shoulders. Coordinates are counterclockwise (x, z), with shared edges and no repeated closing vertex. Apply the tank radius once. The beam is a separate trigger. The entrance coordinate is the centre of the covered gate.
- [mcp-tower-model.js](mcp-tower-model.js) cuts a 20.5 m radius bore through the lower shoulder and a 10.1 m radius aperture through both overlapping well floors. All fins and exterior bounds are unchanged. The 70 parts now use 113 primitives, at most 3 primitives and 12 candidate events per part. The existing low-power polygon tower works with the same replacement plinth.

## Budget and checks

| Mesh region | Triangles |
| --- | ---: |
| Exterior and split ramp | 1,396 |
| Gate and approach | 90 |
| Chamber, floor and vault | 890 |
| Shaft and rings | 832 |
| Beam and glow | 1,008 |
| **Interior including gate and beam** | **2,820** |
| **Complete replacement** | **4,216** |

The GLB is 1,052,984 bytes with four embedded PNGs. Two Blender 4.2.2 builds produced byte-identical GLB and JSON files. The builder imports the GLB into Blender, validates the mesh, compares all 88 exposed ground edges with the collision boundaries and checks headroom across the approach and around the beam. The plan projects the exported solids over an orthographic view with the floor visible through the roof.

The previews use the supplied Three.js lights and the ray-cast body on a plain courtyard. The courtyard camera is at (0, 3, 150), the approach is at z = 61 and the driving camera sits 0.8 m inside the covered gate. The upward view was also checked with the polygon body. These are asset and clearance tests in the supplied harness. Gameplay, camera tracking and stop detection belong to the host game.

## Rebuild

Run in this folder with Blender 4.2, Node and Chrome. The renderer reads the completed WebGL frame directly from headless Chrome.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P build_interior.py
for view in courtyard quarter approach driving chamber up stop plan
do
  ./render.sh "$view" "renders/$view.png"
done
```

Use `./render.sh up renders/up-mesh.png mesh` for the low-power view. The optional `exit` camera looks back down the drive. The pre-existing `renders/check.png` shows the earlier exterior.
