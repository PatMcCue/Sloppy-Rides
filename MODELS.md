# Making vehicle models for Sloppy Rides

The trucks in the game are built from code right now (`src/vehicles/*.js`, e.g. `src/vehicles/eljefe.js`). Any truck
can be replaced by a real 3D model, as long as the model is split into named pieces the damage system understands.

## Loading (src/models.js)
- `loadModel(url)` loads a `.glb` (cached). Put files in `public/models/` and load `'models/name.glb'`.
- Trucks: `modelVehicle(gltf, { mass })` returns what a code truck's `build()` returns, so a roster entry becomes
  `build: () => modelVehicle(gltf, { mass: 950 })` once the file has loaded. Physics is one box around the panels.
- Props: `placeProp(gltf, position, { yaw, scale })` for a few copies, `scatter(gltf, [{ at, yaw, scale }])` for many
  (one InstancedMesh per material: a forest of 300 trees costs a handful of draw calls and one copy of the mesh).
- Every material is converted to the game's cartoon shading and gets ink outlines, so models match the code-built world.
  Materials named `glass`, `chrome`, `mirror` or `light` keep their own shading.
- Compress before shipping: `npx gltfpack -i in.glb -o out.glb -cc -tc` (meshopt geometry + KTX2 textures). KTX2 stays
  compressed in graphics memory, which matters: the tab has been killed for running out of it before.
- Tested by exporting El Jefe from code to `.glb` and driving the reloaded model in a match (dents, parts, wheels all work).

## Code-built shapes (src/shape.js)
Until real models arrive, every box, cylinder, sphere and cone in the game comes from `shape.js` (`Box`, `Cyl`, `Ball`,
`Cone`): same arguments as three.js, but with rounded edges and more sides, scaled by the Graphics setting.

## File format
- Export **glTF binary (`.glb`)**, Y up, 1 unit = 1 metre, truck facing **+Z** (forward), wheels on the ground.
- Rough size of a food truck: 2.3 m wide, 6.5 m long, 3–3.5 m tall including the roof prop.
- Keep it lean: about 20–60k triangles per truck, 1–4 textures at 1024–2048 px. Cartoon style suits flat
  colours and hand-painted textures far better than photo textures.

## Naming: what the game looks for
| Node name prefix | What it is | What happens to it |
|---|---|---|
| `panel_*` | Body panels: kitchen box, cab, hood | **Dents.** Must be reasonably subdivided (no huge flat quads), about 10–20 cm between vertices |
| `part_*` | Anything bolted on: bumpers, doors, mirrors, signs, roof prop, tanks | Loosens, then **rips off and becomes debris** |
| `glass_*` | Windshield, headlights, taillights | Cracks, then **shatters** |
| `wheel_FL`, `wheel_FR`, `wheel_RL`, `wheel_RR` | Wheels, pivot at the axle centre | Spin and steer; can come off |
| `hubcap_*` | Child of a wheel | Pops off first |
| `fx_fire`, `fx_exhaust` | Empty objects (no mesh) | Where smoke and fire come from |

Extras on a `part_*` node (set as custom properties in Blender, which export as glTF "extras"):
`hp` (how tough), `mass` (kg), `hinge` (`x`, `y` or `z`, the axis it swings on when loose),
`swing` (how far it swings, in radians), `explosive` (true for propane tanks).
Put the part's **origin on its hinge or bolt point**: that's where it pivots when it hangs loose.

## Where to get models
1. **Blender** (free). The most control and the steepest learning curve. Start with a "low poly car" tutorial,
   then a cartoon or stylised vehicle one. Build from boxes, bevel the edges, and paint on simple textures.
2. **AI model generators** (Meshy, Tripo, Rodin and others). Describe or sketch the truck and get a model in
   minutes. Results are usually a single fused mesh, so it still has to be split into the pieces above in
   Blender. Use them for props and rough drafts.
3. **Asset stores** (Sketchfab, CGTrader, itch.io, Kenney for free low-poly packs, Quaternius). Check the
   licence allows use in a game. Kits that are already split into parts save the most work.
4. **Commission an artist.** Hand them this file as the spec.

Hybrid approach (recommended): keep the code-built trucks while the damage feel gets tuned, then swap in
models one truck at a time. Props for the levels (barrels, hydrants, picnic tables) are the easiest place to
start using bought or generated models.
