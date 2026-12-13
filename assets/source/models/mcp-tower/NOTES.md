# MCP tower and mesa

- `mcp_tower.glb` contains **74,780 triangles** in **3,626,196 bytes**. Two builds with the Python generator produced identical files. The seven meshes share seven metallic-roughness materials, with flat normals, vertex colours, four emissive materials and alpha blending on the glow. No textures or Draco compression.
- The plaza centre is the origin. Units are metres with +Y up and the entrance facing +Z. The mesa has 448 variable-depth flutes and 112 merlons. The plaza has 256 spiral paths and five connecting rings made of red strips 12–19 mm above the surface.
- Four striped terraces lead to the slotted base. A separate ramp climbs to the entrance. Sixteen overlapping shields carry paired blades above and below, surrounding a stepped emitter. The 1,500 m beam has a white core and six translucent orange shells. The separate 3 m pole is visible with the beam hidden.

## Exported bounds

Measured from the GLB positions in metres, in X, Y, Z order.

| Node | Triangles | Minimum | Maximum |
| --- | ---: | --- | --- |
| MCP_Mesa | 17,536 | (−904.294, −400, −905.009) | (905.045, 2.38, 904.665) |
| MCP_Plaza | 4,928 | (−600, 0, −600) | (600, 0, 600) |
| MCP_Plaza_Lines | 29,824 | (−599.121, 0.012, −599.210) | (599.304, 0.019, 599.242) |
| MCP_Plinth | 8,564 | (−70, 0, −70) | (70, 15.44, 70.5) |
| MCP_Tower | 9,768 | (−39.966, 15.01, −39.966) | (39.966, 80.4, 39.966) |
| MCP_Beam | 3,776 | (−7.22, 66, −7.22) | (7.22, 1566, 7.22) |
| MCP_Beam_Pole | 384 | (−1.5, 62, −1.5) | (1.5, 1566.25, 1.5) |

## Previews and reproduction

Blender 4.2.2 LTS completed the build and rendered all five views with EEVEE at 1280×720, 32 samples and a black world. The script now writes the PNGs to `renders-eevee/` using the same filenames and cameras as the CPU previews in `renders/`. The original previews and the rebuilt GLB match their previous SHA-256 hashes.

The preview lights use less specular reflection to keep the red plaza lines distinct. In `match-4850.png` the grazing light casts no shadows so the flutes remain visible on both sides of the mesa. These lighting changes affect only the previews.

The overhead shot uses the assembled tower in place of the breakup in 5247. The shifted wall shot shows a little of the tower above the rim. The black background omits the film’s horizon, sea and atmospheric glow. Figures and vehicles are outside the model.

Run `python3 build_mcp_tower.py` for the GLB alone. To rebuild the GLB and render the five EEVEE views, run the following command from this folder.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build_mcp_tower.py
```
