# Sloppy Rides — notes for Claude

An original vehicular-combat game in the spirit of Twisted Metal / Vigilante 8 (not a clone): food trucks
fighting in small-town locations. Cartoon world, gritty explosions. Browser game: three.js + cannon-es + Vite.

## Working agreements (from the owner)
- Push to `main` when a piece of work is done, and republish the playable artifact.
- Keep going without waiting for approval; if out of tasks, add levels, characters and detail.
- Aim: high detail and personality, "not generic AI". Real menus, signs, jokes, backstories.
- Chaos should stay fun and free-flowing: hits damage you but keep you on the road; trucks right themselves;
  losing a wheel slows you (axle drags, sparks) but never strands you.

## Run, build, publish
- `npm install`, `npm run dev`, `npx vite build` → `dist/`.
- Playable artifact: https://claude.ai/artifact/SqD5m2KquG3RCdHSitqNfr (slug d12f9d00-7ec5-46be-8cc3-9ad116087b51,
  private to the owner). Republish with publish_files, mode "replace": dist `index.html`, `testlot.html`,
  `arena.html` and every file in `dist/assets/` (hashed names change every build; includes the `.ogg` samples). Get the live version
  with get_artifact first and pass it as base_version.
- Offline copy: `npm run build:single` → `dist-single/Sloppy Rides.html`, one file to open in Chrome. Needed for the
  Switch 2 Pro Controller (the artifact frame blocks WebUSB). Rebuild it into `/mnt/project-files/game/` when you republish.
- Settings live in localStorage `fryhard.settings` (old name kept so saves survive).
- CrazyGames upload: `npm run build:crazygames` → `dist-crazygames/` + `sloppy-rides-crazygames.zip` (copy it to
  `/mnt/project-files/crazygames/`). Only that build loads the CrazyGames SDK (`src/boot-crazygames.js` → `cloudsave.js`):
  its data module is the save (account-synced when signed in), pulled into localStorage before app.js runs; every save
  write goes through `persist(key, value)` (keys in `SAVE_KEYS`; add new saved keys there). First run copies older
  browser saves up once (`sloppy.cgMigrated`). Needs "Progress Save" ticked on the CrazyGames submission, else the SDK
  throws `dataModuleDisabled` and the game falls back to localStorage. No ads calls. Game events: `loadingStart` at SDK init,
  `cgLoaded()` (loadingStop) at the title, `cgPlaying(on)` each frame (gameplayStart/Stop on change: live = match on the HUD,
  not paused/over), `cgHappy()` when a player wins. `__fh.cloud` = { on, env, error }.
- Y8 upload: `npm run build:y8` → `dist-y8/` + `sloppy-rides-y8.zip` (copy it to `/mnt/project-files/y8/`). `src/y8.js`: their SDK from their server (never waited for, no ads, no accounts, saves stay in localStorage),
  the Y8 site's language, and their rule that a game without focus stops and goes silent (`away`, `hush()`; a live match goes to the pause menu). No Free drive, notes, test lot or outside links. Stats arrive as build `y8`.

## Testing
- Headless Chromium via Playwright with `--use-gl=swiftshader --enable-unsafe-swiftshader`; serve `dist/`
  with `python3 -m http.server`. SwiftShader is slow: game time runs well behind wall time.
- Menus: title (Single player / Multiplayer) → `mode` (Quick match / Tournament) → `battle` (Battle Settings chalkboard,
  `src/battle.js`, saved in localStorage `fryhard.battle`) → levels → drivers → loadout. `matchRules()` turns the
  settings into `game.rules` (timeLimit, fragLimit, lives, win, weapons, tod, storm). Split screen is 1-4 players:
  `st.players`, `game.players`, `input.ps[k]`, `cams/comps[k]`, HUD boxes `hud2..hud4` (3-4 players = quarters).
- Weather/time of day: `src/weather.js` `applyAtmosphere()` after the level builds. Storm = `game.storm` (rain fields per
  camera, lightning strikes via `blastAt`, gusts push trucks); wet ground is the shared `wetK`/`wetSky` uniform in
  detail.js (ground grain + surface wear shaders). Night gives rivals fake headlight beams. `NATIVE_TOD` lists each lot's own look.
- No ghosts: every prop at truck height needs a body, a crushable or a snapOff. Low light props under the belly line
  (canoes, kayaks, coolers) are punted by `Game.puntProps`. A static `release` prop is weighed as its release mass in
  truck damage, not as a wall. Audit idea: `__fh.preBake = g => ...` runs before the level is welded; list meshes
  0.3-1.3 m above ground that no body AABB or crushable covers.
- Test hooks on `window.__fh`: `battle` (the live settings object), `st`, `pickDriver(i)`, `go(screen)`, `togglePick(id)`, `startMatch()`,
  `skipIntro()`, `game`, `input`, `bloom`, `comp`, `res`.
- Level indices: 0 railyard, 1 school, 2 rally, 3 pier, 4 drive-in, 5 mall, 6 lake, 7 desert, 8 camp (Tall Tale Lodge), 9 stadium, 10 park (Central Spork), 11 campus (Willamette U).
- Terrain levels (rally, camp): the chassis collides with the heightfield only near the ground (footprint + velocity
  look-ahead in `Truck.update`); a truck whose centre ends up under `heightAt` is put back at its last breadcrumb (`t.rescued` counts).
- Mall garage (Pat, 2026-12-26: a floor more, each a bit taller; then "not extending out from the whole structure", no yellow): `FLOOR` = 6.2 m; ground, level 2, open roof. Ramp 1 goes up inside along the south side
  heading west, ramp 2 along the north side heading east; quarter-round concrete walls (`turn()`, 1.25 m) lead trucks round the corners. All other edges are `edge()`: a .5 m kerb only wheels feel (`bump` with `y`), so
  trucks drive off anywhere. Ticket booth (`topple`) and gate arm (`snapOff`) at the foot of ramp 1. Each ramp lies in a slot in the floor above, ramp 2's longer than the ramp (or its edge squeezes the chase camera).
  `g.indoors(p)` = under a low roof: `chaseCam` tucks in closer and lower (`s.inK`). `g.openAbove` = footprints the solid map treats as open above a height (number or `(x, z) => y`; the map can't describe rooms).
  `g.routes` waypoints with `mid: true` (run-ups, ramps) are never joined halfway, and rivals slow, back up and line up for them; `r` = passing that close will do (a swing round to a ramp's foot). A ramp needs
  20 m or so of clear run-in: with 13 m rivals missed it again and again, so nothing is parked east of the booth. Tests: project files `dev-tools/garage-test/`.
- Mall surroundings = Butte, Montana (Pat 2026-12-26: "not vaguely, accurately"; `mall()` in horizons.js). `butte-land.js` = real USGS heights round the Flat baked to a 180 x 42 table (`butteAt`, `bearing`, `spot(deg, r)`; distance squeezed,
  height exaggerated, everything on its real compass side; baker in project files `dev-tools/butte-2026-12-27/`). `PITS` = Berkeley (rust-red lake) and Continental, drawn ring by ring over a hole in the hills, haul trucks on the benches; uptown on the hill, 12 headframes
  lit red, the M on Big Butte laid out as the eye sees it from the lot. Pat on the first try (2026-12-26): M smaller, town below the pit, its lower half out of sight: the hill climbs through the `below` streets to a high near rim (`lo`). No statue on the ridge, no spires (content rule). Fog starts at 300 here or the town goes pale.
- Roofs keep rain off: a level sets `g.dry(x, y, z)` (drops, splashes, lens water, goo rinse) and `g.dryRect = [x0, z0, x1, z1, roofY]` (floors and walls lose the wet shine there; `siteDry` in sitemap.js, one rectangle per lot).
- Rally's ridge road (Pat 2026-12-26: "more verticality"): `RIDGE` (path), `LIPS` (two jumps: campground, picnic lawn) and `ridgeHeight` in rally.js. It is only terrain height plus floor paint, so it draws nothing extra.
  Flanks stay under ~30 degrees and `heightFn` rounds their feet off, so trucks and rivals drive up anywhere and nothing digs its nose in. `offRidge(x, z)` keeps trees, logs and ferns off the road and the landing strips.
  Rally's terrain has its own cannon material (chassis friction .02) so a belly slides off an edge; `update` levels a truck pitching over a lip. Trees that can fall are capped at 122 (each is its own draw).
  `OVERLOOK` = the flat pull-out at the top with a picnic table and a campfire on a `bump`.
- Campus (`levels/campus.js`): Willamette University in Salem. Terrain base `Y0` = 1 so the Mill Stream channel can dip
  below the lawn; `g.isWater` = the stream (wading drag + spray). The bed climbs to the lawn on a stone apron before every bridge and at both ends
  (`fillAt`, Pat 2026-12-26: "such a pit to get out of"): never put a wall or block across the channel again. Jackson Plaza's parapets are `slick`
  (glance.js: a solid with `userData.slick` turns a truck aside however squarely it's hit). Spaced out 8% the same day (positions, not buildings). The capitol,
  hospital and town are backdrop behind walls/bounds. The 4:15 freight (`g.freight`) runs the 12th Street line every
  55-85 s; `g.danger` marks only the stretch near the train.
- Campus Sky Bridge (`SKY`, `skyBridge`, `skyBank`, Pat 2026-12-26, from a photo of the real one: "just the white frame and fencing", no roof or glass): one straight line at z 55, a grass bank up from the lawn, a deck between
  white crossed-steel frames (one merged mesh, `slick`), a bank down by the lot. The banks are terrain (`heightFn`), sides `SKY.side` (.42) with a soft foot, so trucks drive up or off anywhere: the first version had ramps with a turn at the top and Pat found it
  "a little hard to get on". The freight's top is 5.6 m over the lawn: keep the deck's underside above that. `g.floorOf` ('west' | 'east' | 'bridge') + `g.routes` (up the end and up both sides); no `mid` points, so rivals join wherever they can see. `g.aloft(p)` = up there, so `g.danger` (the train) doesn't apply (bot.js).
  The painted sheet (paths, streets) is mixed in by the lawn's own shader (`material.userData.sheet`, `paintOver` in detail.js), never as a see-through copy of the terrain: that lit the screen twice and painted over the bridge decks and the ballast.
  Streets and walks outside the campus go down with `strip()`, which leaves out whatever would lie under the terrain (the sheet has that part painted): laid a centimetre under the lawn they show far off and turn to grass up close (Pat 2026-12-27).
- Campus gardens (`levels/gardens.js`, Pat 2026-12-27, from photos): the Martha Springer Botanical Garden between Sparks and the Sky Bridge, a Japanese garden in the northwest corner. The lot grew 26 m south and 25 m west for them (Winter Street x -175,
  Mission Street z 145). `bounds.js`: a lot that isn't centred gives `g.bounds` an `x1` (east line) and `z0` (north line) shorter than `x` / `z`; ask `inside(B, x, z, margin)` / `edges(B)`, never `Math.abs(x) > bounds.x`.
  Plants are `planting(g, list)`: one draw per kind, no colliders, laid flat by trucks. The koi pond is a dish in `heightFn` (`pondDist`) under the Mill Stream's own sheet of water. No gate shaped like a shrine's (content rule).
- Campus streets (Pat 2026-12-27: no road just stops): the level's own strips and rails run to 700 m, `campus()` in horizons.js carries State, Mission, Winter, 12th and the track bed on to 1500 m, and the town grid closes in a ring round campus. Move a street in both files.
- Blades of grass (`grass.js`; Pat 2026-12-27: "major popups"): no rim to see. Tufts thin out from 40% of the way (`thin`), each has its own distance to start growing at (`rank`), and starts in the colour of the paint under it.
- Boxes on a heightfield (fastloop.js `convexHeightfield`, 2026-12-26; players' match_end had campus game logic at twice any other lot): where the ground is dead level under the whole box it touches like a flat floor, a few corner points. Campus's 1.72 m grid cost a third of its physics before.
  So keep level ground exactly level in a `heightFn` (no tiny noise). Far copies of trees keep a third of their leaves, 1.7x the size (`fewerLeaves`, lod.js).
- School (`levels/school.js`, redrawn 2026-12-26; Pat: "bigger", "more realistic", roofs you "can still just drive off"): one building round a courtyard, roofs at `L1` 5.6 (west wing, cafeteria), `L2` 9 (classrooms),
  `L3` 11 (gym). Up: two grass banks (`bank(... soil, slip: true)`: slip = its flanks are slippery, else a bumper that digs in stops dead) and full-width sloped metal roofs between levels; no kerbs, no road paint.
  Off: any edge. Roof edges are a 14 cm coping with no collider: keep it so. `levelOut(g, zones)` (lkit.js) levels a truck that drove off and pushes one that leans nose-down on a wall clear of it; `ledges(g)` (ledge.js) hops
  one that hangs on an edge; `slick(g)` = material bodywork slides on. The gym's plywood kicker (`JUMP`) lands in the lot: keep x 66-78 clear out to z 42. Drive-through under the west wing at z -27..-13.
  Courtyard (Pat: "too easy to get stuck in"): 12 m open to the lawn, 14 m under the west wing, corners cut by `slick` planters; keep its middle empty. Bus loop (`BUS`) and lot drive run out through shut gates (`boundsFence(..., gaps)`)
  onto Maple Street in horizons.js, which rings the school and the town park (`townPark`, seen, never reached). The floor is 420 m wide, so roads out there need `clip: false`.
  Behind the gym is the kids' hangout (`levels/hangout.js`): keep it harmless. Tuning a jump: `dev-tools/roof-2026-12-26/` (project files).
- Rivals between floors (`g.floorOf`, `g.routes`, bot.js): a route can be a list of routes (nearest foot wins). They join at the furthest waypoint they can see at bumper height, steer onto a ramp's centre line, and rejoin
  if they end up beside it. On a slope no step between waypoints may climb more than 2.4 m (the rival thinks it fell off and starts over). Put the last flat waypoint 13+ m before a ramp's foot, plus one off to each side. `mid: true` on a waypoint = part of a run-up, never a place to join (mall garage).
- Camp: lake surface `WY` = 2.2 on terrain; `g.isWater(x, z)` marks the lake (detail/quirks skip it); deep water drags trucks to shore and hurts.
- Camp cabins (`levels/cabins.js`, Pat 2026-12-28, from photos of the real ones): round red-brown logs crossed at the corners, red standing-seam roofs, green trim, stepped brick chimneys. `style` 'open' (gable front, pole rails, name
  under the eave) or 'screened' (roof runs on over a screened porch). `Build` writes logs, boards, roofs and brick straight into one geometry on one painted sheet (`CELL`) with one material, so all cabins and the mess hall roof weld together. Porches have no collider: each half is knocked off (`snapOff`).
  Windows have one level sash bar and no upright (content rule: no crossing bars).
- Camp lake = a mirror (`mirror` option of `waterMaterial`, waterkit.js; Pat 2026-12-28, from a photo of Salmon Lake; this lake only). The lot is shot once into a sharp cube (512, Medium 256) instead of the blurred reflection map; the shader follows each ray to the shores (`box`) so trees stand on their
  own reflections, and bands of breeze show pale sky. Phones / Low: a tree line worked out from noise. Its cost is paid for by leaving shadows and the soft reflection lookup off that water: keep them off.
- Wrap `input.poll` (don't replace it) to script driving.
- `__fh.freeCam = { pos: [x, y, z], look: [x, y, z] }` parks the game camera (set to null to hand it back): use it for close-up screenshots.
- Look at screenshots; numbers alone have misled before (e.g. the rally start banner filling the camera).

## Free drive and Pat's notes
- Title → Free drive (`startFree` in app.js): lot → driver → straight in (no loadout, no countdown). `rules.free`: no clock
  or score, rivals are `PARKED` (game.js), the player's `t.damage` is a no-op (dents/parts still come off). Borrows
  BATTLE like Play now (`st.freeSaved`, restored by `endFree` on the way to the title). `game.placeTruck(f, pos, yaw)`.
- `src/notes.js`: N / D-pad down in any match pauses, grabs the canvas (HUD left out) and opens a note card. Free drive
  adds Time / Storm (reload at the same spot, `st.place`) and Fix truck. Not in the CrazyGames build (`NOTES_ON`).
- In the artifact the notes go to its `db` collection `notes` (doc id `n-YYYYMMDDhhmmss-xxxx`: text, at, level,
  levelName, pos, yaw, cam, look, tod, storm, driver, cab, build, status, reply, shot = asset id). Read them with
  `db_query` (slug above, collection `notes`, orderBy -at) and the screenshot with `read_asset`. Answer by writing the
  note back with `status` ('seen' | 'fixed' | 'question' | 'wontfix') and `reply`: Pat sees it in All notes in-game.
  The artifact declares `capabilities: { db: {}, assets: {} }`; keep them when republishing.
- Offline copy / localhost: notes live in IndexedDB `sloppy-notes`; All notes → Download notes gives one .json with
  the screenshots inlined (Pat drops it in the project files).

## Map of the code
- `app.js`: menus, HUD, cameras, post-processing (`finish.js`: MSAA target → NaN scrub → bloom → finish), settings, tournament.
- `camguard.js`: keeps chase/death/finale cameras out of scenery. `camGuard()` = terrain line walk + fat physics ray
  (static colliders) + the solid map: `buildSolidMap()` draws the level from above and below at match start into
  `game.solidMap` (lowest/highest solid surface per 0.4 m cell, eroded so poles don't count); a camera inside it hops
  over or slides toward the target. Meshes flagged `userData.ground` / `camThrough` are left out. Test hook `__fh.camInside`.
- `cab.js`: first-person cab view (D-pad right on any pad, V / `;` on keyboards; horn is D-pad up). Seat found from the
  truck's `windshield*` parts; own-truck meshes between eye and glass (and roof lamps over the cab) move to layers
  `CAB+j` (j != k) so only that player's camera skips them; the cockpit (dash, pillars, wheel, gauges, dice, wipers,
  permit sticker) and the crack glass live on layer `CAB+k`. The opening is laid out in degrees from the
  eye (`VIEW`, `seatOf`), not at the truck's real glass size, so every truck sees the same amount of road (a player: "could hardly see
  anything", 2026-12-22): keep the middle clear, no visor, thin pillars, wheel rim just over the dash. `paneGeo` fades cracks and dust in front of the
  driver. Own-truck bits beside or just ahead of the seat (door mirrors, awning fringe, trinkets) are hidden from that player's camera. 12 crack kinds (`CRACKS`), one more per ~7.4% damage;
  `cabGlassQuad` masks the LENS water/mud/snow to the windshield, `cabWipers` sweep it off. Hooks: `__fh.cabOn[k]`, `__fh.cabRig(k)`.
- `game.js`: one match — physics world, fighters, scoring, blasts, fires, puddles, headlights.
- `truck.js`: vehicle physics, damage, dents, parts, wheels (`WHP`, `canLoseWheel`, axle drag), knockback
  (`knock()`), stabiliser and self-righting, generated underbody.
- Handling lives in `DRIVE` (truck.js): cruising top speed 22 m/s x engine^.7 (pull fades out near it; only nitrous goes
  past, up to ~34, then `bleed` eases it back), steering lock and turn-in that narrow with speed, `settle` (nose stops
  swinging when you let go), tyre grip and the handbrake's rear share; `t.reach` reins in short wheelbases. Sticks and the
  touch stick go through `easeSteer` (input.js); keyboards don't.
- `vehicles/*.js` + `vkit.js`: each truck's model, livery, menu art. `roster.js`: drivers, stats, taunts.
- `input.js`: pads (standard mapping) + keyboard. `switch2.js`: Switch 2 Pro Controller over USB-C in Chrome/Edge —
  WebUSB sends SDL's wake-up handshake, WebHID reads report 0x09, exposed as a standard-layout pad. No Bluetooth.
- `waterkit.js`: every level's water (pier ocean, camp lake, rally creek, ice holes, park fountain). One patched
  MeshStandardMaterial: scrolling wave normals, a baked depth map (`bedTexture`: shallows clear, shore/piling foam), up to
  24 ripple rings from one uniform array (`g.ripple`, wakes, splashes; scenery rings are `soft`), rain rings from `wetK`,
  ocean swell. Reflections = the level captured once into a 128 px 8-bit cube: `captureWaterEnv` sets it up at match start
  (cleared to sky colour, so shaders never recompile), `tickWaterEnv` draws one face every other frame after the intro's
  shaders are built (six faces in one frame crashed iPhones). Skipped on phones / Low. Sprites and additive beams hidden,
  values clamped (a half-float capture made NaN black holes in foam). `waterFallback` swaps in plain water if the shader fails. Levels register
  with `g.addWater({ mesh, y, test, envAt })`; `g.waterAt(x, z)`, `g.splash(pos, power)`; `waterTick` does wakes,
  entry splashes, bobbing, `g.waterFlow` drift and floating debris (sinks after 25 s).
- `sauce.js`: meatball noodles, spatter and fading sauce-trail splats (two instanced meshes, fixed caps). Soda Geyser's
  cola jet mesh is `colaJetMesh()` in `water.js`; the shake → pop → jet sequence runs in `Loadout.tickJets`.
- Food that sticks (`goo.js`, Pat 2026-12-22). Each messy truck gets one layer (of 12) of a 512x256 array texture: its box unfolded into five
  faces at 36 px/m, colour + thickness, painted on the CPU (`dab`) and only the changed rectangle sent. The truck half of the shader is spliced
  into `wear()` for materials marked `userData.goo` (`gooReady` in app.js; not wheels); a batched piece carries its layer in its
  instance colour's alpha (1 = none). `game.goo.splash(truck, at, dir, food, power)`; which weapon leaves what is `SHOT` / `BLAST` / `SIG`, so give a
  new food weapon a line there. High: blobs run (`runTick`, `quick` ones reach the skirt), hang in strings and fall; smooth, raised and glossy only on the
  `rich` rung. Medium: the same stains painted already run (`drip: false`). Low: `game.goo` is undefined. `rinse()`: rain slowly, creek/lake up to
  the waterline and higher the faster you go, puddles low down, hydrants everything. Cab view: `gooPane` on the glass, wipers thin it (`wipe`).
  `?nogoo` = off, for comparing.
- `touch.js`: phones/tablets. On-screen kit (floating drive stick, Fire/Fire 2/Special/Boost/Drift/Flip, pause) merged
  into player one in `input.poll`; shown only in a live match, hidden when a pad is connected. `?touch` forces it on desktop.
  `fitUI()` draws the menus/HUD in `#ui` at a virtual size of at least 1000x560 and scales down: the stylesheet's vw/vh
  are `var(--vw)`/`var(--vh)` (write new ones that way). Classes on `<html>`: `touch`, `short` (phone landscape),
  `lots6` (laptop-height level grid: three rows of four, cropped postcards, no blurbs), `narrow` (portrait). Portrait phones get a turn-sideways screen. Phones default to Low graphics.
- Tortilla Saw (`weapons.js` `sawFind`/`sawTick`/`sawSpray`): finds what the blade is in (truck/prop by ray, welded scenery
  by physics ray: static bodies carry `userData.mat` ('metal', 'pine'; default concrete 'stone'), crushables carry `mat`)
  and sprays per material: streaked sparks (`streak` option on fx particles), `fx.chip` flakes/needles, dust, slats;
  `SawVoice` in audio.js is its continuous whine + grind. Tag new static colliders and crushables with a material.
- Food projectiles (Pat, 2026-12-21; `weapons.js`): Waffle Discs (`waffle()`: skims at bumper height, up to 4 wall bounces that lean
  toward a rival, slices light props) and Jalapeño Poppers (`popper()`: lobbed, two hops, then blast + burning cheese). A
  shot with `step(dt)` flies itself in `updateShots` (return false = gone); `wallBetween` finds welded scenery. Lobbed
  weapons (`LOB`: meatball, popper) launch through `Loadout.lob()` (solves the arc onto the bracketed rival, with lead);
  `Loadout.landing()` predicts the landing spot and hitfx.js draws it as a small faint crosshair (Pat: subtle; none once the brackets lock on a rival). Each driver has one of the
  two as a 4th To Go, open from level 1. Meatball bodies carry `userData.by` so hits credit the shooter. Meatballs keep a soft, thin sauce trail (`soft` in trails.js: no hot core, no dot; Pat: not such a highlight) and noodles stream off each ball (sauce.js).
- Cheddar's (Pat, 2026-12-23; `vehicles/cheddar.js`, driver 12, Marlene): from photos of a real grilled cheese truck, so no real phone number, web address or
  copied logo. Its weapons: Cheese Pull (`melt`: two sandwich halves on a cheese rope, `cheesePull` / `wrap`), Soup of the Day (`soup`: lobbed, leaves a 6 s
  scalding puddle), Panini Press (`press`: front jaws, `tickPress`, bites, holds .75 s, spits the truck out) and the special `bigCheese` (a rolling, homing wheel).
  Its look (Pat 2026-12-23: "on par with all others") comes from `cheesekit.js`: one painted 1024 sheet (`CELL`: toast, crumb, cheese, wax, soup, wood...) and one material
  (`pantryMat`) shared by the roof sandwich, counter, launchers and shots; `slab`/`skin` map a shape onto a cell. Launchers `bake()` themselves: keep the piece count near the others'.
  `Truck.cheese(sec)` sets `cheesed`: half throttle, heavy steering, no boost; strings drip off (`cheeseDrip`). It slows, never strands.
- Freezer Ray (Pat, 2026-12-22): the beam does steady damage plus a chunk every 0.8 s it stays on one truck (`Loadout.frostbite`: ice
  cracks off, fog rolls out from under it and off its roof); a full charge is ~63 of 100 on an unarmoured truck.
- Rumble (`rumble.js`): per player, short `hit(k, strong, weak, ms, curve, delay)`s that fade plus per-frame `hold(k, s, w)`
  buzzes; the strongest goes to `input.padFor(k)` once a frame (app.js `frame`, only while `rumble.live`). Trucks of human
  players get `t.feel(...)` / `t.feelHold(...)` (game.js spawn): crashes in `Truck.impact`, weapon hits, blasts, landings,
  lost wheels, axle drag, boost; weapon trigger feel is `KICK` in weapons.js; `g.quake(at, s, range)` for trains/blasts.
  Switch 2 Pro rumble needs the game's own link (`sw2.live`): on Chrome's raw view of the pad the buttons work and rumble can't.
  `sw2.connect()` therefore asks for HID (buttons + rumble) before USB (wake-up); on the raw view (`noRumble()` in app.js) a
  feed line at BATTLE! and a "Turn on rumble" button in the pause menu say so. `_rumReset()` clears stuck reports on a new link.
  Standard pads: `vibrationActuator.playEffect('dual-rumble')`. Switch 2 Pro (`?nosw2rumble` = off; once gas/brake died mid-match with it on, so switch2.js re-wakes a pad quiet > 0.6 s; F9 = live readout of reports in/out); `sw2.rumble(s, w)` streams HID report 0x02
  every 12 ms (SDL's `UpdateRumble` encoding, amps capped at 29000). Setting `SET.rumble` (On 1 / Light .5 / Off 0).
- Truck close-ups (`paint.js`, High's extras rung only: `rich.js`, dropped first by the ladder). `dressTruck()` marks the dentable toon
  panels (`userData.paint`) before `sharpen()`; `surface.js` splices `PAINT_*` GLSL into those (program key `wear-paint`), all behind
  `richK > 0.5` and a 46 m check. Panels carry `dentK` (x = paint knocked off, y = scratched; `dentPanel` fills it, `repair` clears it;
  batched like any attribute). Reflection = the lot shot once from the player's spawn (`capturePaintEnv`, faces drawn after the intro's
  shaders by waterkit's `shootFace`): paint reads the 256 cube, chrome/steel/glass get its blurred copy as `envMap` (same size as the stock
  one, so no new shaders). `paintEnv` only points at the cube once it's finished (else a feedback loop). Medium/Low build none of it.
- Truck damage (2026-12-23). `dentPanel` (kit.js) folds sheet metal in straight pleats with a raised lip; `dentK` is x paint gone, y scratched, z torn
  (over 1 = embers glow in the hole). Tears, bare steel and char are drawn in the wear shader (`TEAR`, `CHAR`, `LITE_COLOR` in paint.js): High full, Medium 'lite',
  Low none; no extra draws. `chip` = paint off without bending (gunfire). Doors and bumpers bend with the body (`pt.soft`, `bendable()` in vkit.js). `Truck.totaled` caves in
  the roof, `char(1)`, `ember()` cools at 5 and 11 s. Several dents at once go inside `dentTogether`. All copies of a truck share painted textures (`paintCached`): never
  draw on one truck's canvas. `Game.onDebris` must not switch `castShadow` on for pieces with a shadow stand-in (`lodDone`): that was ~200 extra draws a fight.
- Fire and smoke shader (fx.js): fireballs end as soot with fire in the folds; a puff or fireball bigger than its distance to the camera thins out (`vNear`), so a blast beside you never
  fills the screen; soft puffs sit on the ground they were born over (`p.gy`). The blast light sits above the blast: on a panel it burned that panel white. Every fire and blast light is also capped by `Game.panelGap` (distance to the nearest truck's bodywork).
  A shot that flies itself (`step`) must call `g.shotLanded` when it hits a truck, else no burst. `Breakable.gutted` = what a fuel fire leaves of a parked car.
- `weapons.js`, `pickups.js` (oil, ammo, java, foil, spare tire), `bot.js` (rival AI), `props.js`
  (Breakable: materials, fire, char, burn-down; wooden signs with `release` + `mat: 'wood'` + a painted board splinter into
  lettered slats above 5.5 m/s via `shatterWood`; `snapOff(g, meshes, {x, z, r})` knocks body-less decoration loose as debris), `quirks.js` (tube men, cows, bouncy castles…),
  `detail.js` (ground grain, clutter, contact shadows), `audio.js` / `fx.js`.
- Audio (`audio.js`): all synthesised. A watchdog resumes a suspended context and, if any NaN/Infinity reaches the
  output (one bad filter sample poisons the master compressor forever in Chrome), rebuilds the whole graph;
  `__fh.audio.health` counts reboots/resumes/stalls and keeps a log, `__fh.audio.poison()` tests it. F8 (or `?audio`
  in the URL) shows a live sound panel. Music is queued 2 s ahead so slow frames can't punch holes in it. Avoid feedback loops in the graph.
  Engines are recorded loops (`src/engine/<gas|heavy|small>/0-idle..3-high.ogg`, CC0) crossfaded by rpm in `Engine.updateRec`;
  the synth engine is only a fallback if they fail (trucks stay silent while they decode: synth idling was the level-load drone).
  Downshift blip + gear clunk, overrun backfire, `Engine.brake()` squeal (game.js `updateSound` detects brake against travel),
  per-truck horns (`HORNS` in audio.js, `sfx.honk(at, charId)`), engine start at level load. Pat's Pixabay clips (crashes,
  horns, braking, starts) live in gitignored `src/sfx-local/<group>/` (Pixabay forbids redistributing them loose; fine inside
  the game build). Restore before building: `cp -r /mnt/project-files/audio/pixabay-clips/{car-crash,brake,horn,start} src/sfx-local/`.
  `__fh.audio.buses()` = rms per bus. Music's reverb send is post-fader now.
  Explosions (Pat 2026-12-22: "too repetitive"): `sfx.boom` deals one of eight kinds (`BLASTS`: pop, snap, crack, whump, crunch, slam,
  double, roll; `BLAST_FOR` = which fit a power), none of the last three. `sample()` skips a group's last ~60% of files, `even`
  levels them by loudness. No long filtered noise in a blast (Pat: "staticy"): the fire is a recording (`fire-roar`), tails are panels, pans and glass. Engines sit at `ENGINE_MIX` = .2 of the Effects slider (was .4: "tone down"), rivals at level .5.
  A match starts with one soft bell (`sfx.orderIn`), then 3-2-1 ticks and a double service bell over a thump (`sfx.countdown`). No horn there (Pat 2026-12-22).
  Truck body hits use `sfx.metalHit` (against truck/metal/wall, glance, heavy). Optional recorded layers: drop files
  in `src/sfx/<group>/` (see its README); 25 Kenney CC0 metal hits are there now. Republishing: the hashed `.ogg`
  files in `dist/assets/` must go up too.
- Sound that stays on (2026-12-26, a player: "the sounds kept bugging and turning off"). `busy()` (audio.js): when too much plays at once, `rankOf` decides what is skipped: rivals' scraps, then small change (`SMALL`),
  then the rest, your own (`heard.own`) and last `VITAL`. A new effect needs no priority number, only a line there if it's small or vital. (The old number was read backwards: in a big fight your own hits were the first to go.)
  The context is built at boot (`primeAudio`) and samples, engines and the menu song load then; the first click only wakes it. `soundAsk` (app.js, `#soundAsk`) asks for a click whenever the browser holds the sound back.
  Songs: `music.warm(name)` gets one ready (driver / loadout screens, `newGame`), `music.play` lets the old one run until the new one is ready. Level songs are rendered bar by bar (about 1 s; all at once took 6 s).
  Results card: sting, then music after 3.5 s (phones: the lot's song, not the 50 MB menu song). Decoded sounds outlive a reboot; a context a real click can't wake is replaced inside the next click.
  match_end carries `snd_off` (seconds with no sound allowed), `snd_restarts`, `snd_skipped`, `snd_gaps`. Slow phones (stats 2026-12-26: up to 4,800 holes a match on Android at 8-22 fps): `LIGHT` (Android and small machines, not iPhones) = 24 kHz, no reverb, half as many sounds, a longer queue; about a third of the
  processor time. `room` = share of the sound budget in use on any machine: cut by a third for every 3 s with holes (floor 30%), handed back slowly; under 60% the reverbs are unplugged. `snd_room` (percent) in match_end; `?lightsound` / `?fullsound` to compare. Safari can't count holes.
  Testing the click rule: Playwright's `evaluate` counts as a user gesture, so record from an init script. Tests: project files `dev-tools/audio-2026-12-26/`.
- HUD clutter (Pat 2026-12-22, a reviewer: "noticeable clutter"): `g.say(s, t, color, rank)`: rank 3 = it happened to the
  player, 2 = news (default when coloured), 1 = jokes/scenery. `feedLines` (app.js) shows two lines at most (one under a
  tip card), rank 3 first, rank 1 only when nothing else is up, repeats as ×N. Taunts are bubbles only. The rivals board is
  the top three plus the players. Centre screen is for hit pops, WRECKED and the end; other `hBig` notes get `.low`.
  `html.driving` (set each frame) hides the mouse pointer: match on the HUD, not paused, no note card, not touch.
- Frame rate (`app.js` "Adaptive quality"): the graphics preset is the top rung of a ladder (`buildRungs`: pixel ratio, shadow
  map size, bloom, MSAA cap); `adaptRes` steps down after 1.5 s under ~55 fps and back up after 4 calm s (a failed rung's
  wait doubles; under ~16 fps it drops four at once). It holds only when game logic alone (`perf.upd`) fills the frame
  and the GPU timer shows spare time: draw-submit time waits on a slow GPU, and counting it as CPU kept Windows laptops
  on the top rung at 7 fps. The two bottom rungs redraw the shadow map every 3rd/4th frame (`res.shadowEvery`; turning
  shadows off rebuilds every shader) and cull small pieces from further in (`cullStats.scale`). `sim.dtMax` = 1/20.
  `res.held` = the browser is capping frames at an even 30 fps (power saving) while CPU and GPU sit nearly idle: not a slow machine, so the ladder
  keeps the picture (it used to fall to the bottom rung; Pat's Mac, 2026-12-22). Needs the GPU timer, so not Safari. F3 says when it's on.
  Frames over 500 ms don't count, so test it at a small viewport (320x180 walks the ladder in SwiftShader).
  match_end has `upd_ms` (game logic) beside `cpu_ms` (logic + draw submit). Physics uses cannon's `ObjectCollisionMatrix` (game.js):
  the default array one wiped n²/2 flags before every step (14% of frame JS with ~700 bodies). `Game.liteLights(tod)`
  (Low preset, or a match that starts on the bottom two rungs): one explosion flash light, no fire glows, player
  headlight spots only at night; runs before the first draw so nothing compiles twice. Default preset by GPU class (`GPU`): Intel/AMD integrated start on Medium.
  `cull.js` stops drawing pieces under 3 px (outlines 6 px) of radius on a 1080-line screen (layers, not `visible`);
  `bake.js collapseGroups` draws a multi-material mesh once per distinct material. Draw calls are the main cost
  (700-2,200 a frame). Trucks: `truckbatch.js` draws every truck's pieces in shared BatchedMeshes (one per look, colour
  per instance; hosts move to `BATCH_LAYER` 29, Raycaster patched to see it). Pieces leave when their material, glow,
  mud or layers change (cab view) and rejoin later; dents are copied in (`setGeometryAt`). Wear/outline shaders handle
  `USE_BATCHING`. Unique textures (liveries, decals) are still one draw each: an atlas would be the next step. match_end carries
  gpu/dpr/cores/cpu_ms/gpu_ms/draws/rung_end/rung_low for this.
- Lighter matches on phones that can't keep up (`lighter.js`, Pat 2026-12-26; Android under 15 fps: 9 in 10 matches quit). Measured, never guessed: two 2.5 s stretches in a row under
  16 fps (fly-over) or 20 (driving) with the ladder at its bottom. Then `game.light` = 800 particles, 40 bits of scrap, wrecks towed after 8 s, and `game.keepRivals` = 3: the extras are gone behind the fade before the
  3-2-1 (`sendHome`), or found out later, one stays wrecked at its next wreck (`f.leaving`; never the bait, a story's named rival, the boss, the leading rival, a Hotline stop's crew, or in last truck standing).
  Remembered in `sloppy.slow` (this device only, not in SAVE_KEYS): next matches are built with three; one that runs at 45+ fps clears it. Only where the game picks the count (Play now, stories):
  Battle Settings and the Tournament keep the player's number. match_end: `light` ('start' | 'fly' | 'play') and `rivals_end`. `?light` / `?nolight`. Rivals who leave are taken out of `g.fighters`: don't keep indexes into it.
- Same picture, less work (2026-12-22). `fastloop.js` patches three and cannon with exact stand-ins: world matrices are
  rebuilt only when position/rotation/scale or the parent changed (`_wv` = version; if you write `matrix` by hand set
  `matrixAutoUpdate = false` and `matrixWorldNeedsUpdate = true`), solids are drawn grouped by shader with the ground last and the
  backdrop in three's own order, idle bodies are never paired. The scene's matrices are updated once a frame before drawing
  (app.js), so anything moved during a render needs its own `updateMatrixWorld()`. `TruckBatch` only batches looks shared by 3+
  pieces (`MIN_SHARE`) and also runs over the level's loose props (`game.propBatch`, `props: true`); no wireframes, stencils,
  mirrored or see-through pieces. Batched pieces are culled with `userData.far`, not layers. Dynamic buffers: skip the upload
  when nothing is in use (`addUpdateRange(0, 0)` sends the whole buffer).
- Slow lots pass (2026-12-24, Pat: "bottom half of levels for frame rate ... without sacrificing anything"; Mac and Intel players had 24 fps on lake, desert, mall). What moves stays in its batch:
  `putMatrix(mesh, id, m)` (fastloop.js) sends the graphics card only the rows of a batch's matrix texture that changed, so spinning pickups, the carousel and turning wheels no longer leave to be
  drawn one by one. Muddy trucks stay batched too: `mudT` (mud.js) is a table with one row per truck, found by the seat number packed in the instance colour's alpha (alpha = 1 + goo layer + 16 x seat;
  `state()` in truckbatch.js packs it, `wear` in surface.js reads it: change both or neither). Lake holes: loose chunks and slabs are three instanced meshes (`g.iceBits`), room for `HOLES` = 7 at once; move
  the plain Object3Ds in `h.bits` and `writeBits` copies them over.
  Ground is drawn last, smallest floor first (`area()` in fastloop.js), with `depthFunc` Less, so grass under a rink or a path is never shaded: any new floor material gets this through `groundGrain`
  (`userData.floor`). Far land (`kit.land`) is drawn first; on the mall and campus (`late: true`), where walls hide it, after what stands on it (`renderOrder` 45, sky 50). On rally that order cost 12%: time it per lot (`togg2.mjs`).
  Physics: `aabbQuery` searches one flat array of body boxes; if you change a body's `aabb` by hand call `boxMoved(b)`, otherwise set `aabbNeedsUpdate`. The solver only visits bodies that are in a contact.
  Checked with `dev-tools/perf-2026-12-24/` (project files): `solver.mjs` and `trace.mjs` compare both with the plain versions.
- Painted pictures side by side (`sheets.js`, 2026-12-28; Pat: faster "without sacrificing detail or anything we've built"). Every sign, plate and livery panel had its own picture and so its own draw (66 for the trucks, 171 for Central Spork's props).
  Before anything joins a batch, `TruckBatch.layOut(roots)` puts pictures of the same size and settings into one array texture (`Sheets.plan`); the layer number rides in the instance colour's alpha above the food tile and mud seat (`LAYER`; `readSheet` takes it off again in the shader).
  Pictures that only differ in how they repeat share one array (`twin`), and so do a sign and its glow. A picture repainted during a match (its `source.version` moves) leaves its sheet and draws itself; a new picture made mid-match never gets a sheet. `?nosheets` = off, for comparing.
  The originals are let go (`onSheets` in app.js), else every picture is on the card twice: after any change here compare graphics memory with the build before (`mem.mjs`; also Low's peak while loading).
  A part of a many-sided shape now brings only its own corners into the batch (`strip(..., pack)`, `fresh` copies them again after a dent). `fastray.js` = three's ray against a mesh without the rubbish it makes, same hits.
  Scorch marks read the panel's own vertex colour (`vSoot` in paint.js), not `vColor`: in a batch that also holds the paint colour, and navy or black panels looked burnt.
  Main-thread time a frame, twelve lots, software renderer: 5-27% less. Tests: project files `dev-tools/perf-2026-12-28/` (`same.mjs` = one mid-fight frame drawn both ways).
- High's extras (Pat 2026-12-22: "only for high setting and make sure we aren't sacrificing performance"). `rich.js`: one uniform,
  1 only on the rungs above the plain High picture (`baseRung()` = where the plain ladder starts; see "Ladder with extras"). On ordinary screens that's one rung, reached when calm with the
  GPU under 10 ms and dropped first; stats number rungs by pixels (`step`; `rich` 1 = ended with them on). Code for extras is only compiled when `rich.build` (High, not LOWMEM). Budget: no lights, no render targets, no draw passes.
  `softsun.js`: contact-hardening sun shadows, steered by `L.shadow.radius` (over 8 = soft). `wetlights.js`: signs, bulbs, head and tail
  lights mirrored by the ground shader as rectangles from a 14-entry uniform list, refilled per camera in `scene.onBeforeRender`; found
  automatically from unlit materials brighter than paint (`g.glows`). On in rain and at night; a clear night gets damp blacktop (`uDamp`).
  A/B: `__fh.applyRung(0)` = with extras, `(1)` = plain High (on a 1x screen; `__fh.res.rungs` lists them).
- Phones freeze on anything built mid-match. The warm-up `compileAsync` runs with `comp.sceneTarget` set as the render target: compiled
  for the bare screen, ~60 shaders per lot were linked a second time in the first frames (`linkProgram` calls after the intro should be 0-1).
  Prop batches are cut to size after `adoptLevel` (`settled`): none is born or grows later; what doesn't fit draws itself.
- One match in memory at a time (Pat 2026-12-25: iPhone died at the end of a level). Anything made inside `results()` that outlives it (`rAction`, `rStory.onclick`) keeps the whole match alive while the next is
  built: `endGame` resets them, so a new handler there must be reset too. On `LOWMEM`, `newGame` tears the old match down, draws nothing for 400 ms (`loadCover.clearing`), then builds; the menu song (50 MB decoded) is let go
  for the match and one rendered level song is kept. Check with a heap snapshot (`held.mjs`, project files `dev-tools/iphone-2026-12-25/`): the last `Game` must be gone once the next one runs.
- Crash notes from real iPhones/iPads (PostHog `unclean_exit`, 2026-12-25): 8 of 10 end within a second of 9-14 `blastAt`s in half a second, or on the results card seconds later. Cause not proven. In a replay
  (`burst2.mjs`, `touchb.mjs`, `cover.mjs` beside `held.mjs`) smoke, sounds and textures stay under their caps; dents were what multiplied (80 reshapes a second, each sent to the graphics card), so `LOWMEM` limits them in a volley.
  The note now also carries `parts`, `loose`, `live` (sounds) and `slow` (longest recent frame, ms), on the results card too: read those before guessing again.
- Post chain (`finish.js`): `Chain` = scene into its one anti-aliased target (`sceneTarget`) → `GlowPass` (bloom, reads the scene directly and scrubs
  NaN on the way; no full-size blend) → `FinishPass`: glow, lens water, NaN scrub, tone map and palette in one draw to the screen, in four variants (glow / lens on or off;
  `warm()` builds them behind the loading card). A new full-screen effect costs phones a whole extra trip through memory: add it to `FinishPass` if it needs only its own pixel.
  `ScenePass` drops the depth samples before the anti-aliasing resolve on Apple and Android chips.
- Same picture, cheaper pixels (2026-12-23, Pat: "make graphics better while not sacrificing frame rate"). `shaderdiet.js` patches three's light loop (a lamp that's off or
  out of reach is skipped) and holds the 4-tap shadow edge `TENT4` (same weights as the old 3x3). `surface.js` `wearTri` only looks up the sides of the triplanar grime that count. `slimshadow.js`
  deletes the colour texture three gives the shadow map. `fxtrim.js`: smoke and flame sprites are drawn as eight-sided outlines worked out from their own alpha
  (a puff's covers half its square), so a new sprite sheet needs a `trim`. `releaseMenus()` frees the menus' textures on every device during a match.
- Objects nobody draws (`bare.js`): while the picture is drawn, branches with nothing drawable in them are off the scene tree. Whoever changes an object's `layers` must call
  `touch(o)` (adding a child does it by itself; everything is re-checked twice a second). `fastloop.js` `updateScene()` replaces `scene.updateMatrixWorld()` in `frame()`: a part that hasn't moved on its
  parent for 40 frames is asked every fourth frame, as are the insides of still props over 60 m away; ink outlines and shadow stand-ins are `_leaf` (never move by themselves). LOD, culling and
  material checks go round a quarter of the list per frame. `__fh.walk.lazy = false` = look at everything every frame (exact comparisons), `__fh.bareStats.on = false` = plain scene tree.
- Respawns (2026-12-23): building a truck in one frame froze the picture for 100-180 ms on a slow machine. `truckKit()` (truck.js) is a generator (build, underbody and half the parts, the other
  parts, weld, stand-ins, surface pass `game.kitPass`); from 1.2 s after a wreck `Game.update` runs one step every .3 s (`f.kit`), and `spawnFighter` finishes whatever is left. New work on trucks goes in as
  its own step, not in the constructor. `shape.js` `memo`: boxes asked for before are copied, while a truck is being built.
- Graphics memory after a match (2026-12-23): `Game.dispose` only reaches what's in the scene and only what it names. An InstancedMesh needs its own `dispose()` (its matrices are a buffer of their own), so do a BatchedMesh
  and a render target (disposing its texture frees nothing). The title screen should be back near 70 MB after every match. `TruckBatch.swap` puts a multi-paint piece's far copy into the batch, part by part.
- Ladder with extras (2026-12-23): on retina screens High's extras stay on from 2 down to 1.5 dots per pixel and go only then; a match opens at 1.75 with extras. A chip whose clock reads a whole frame while
  every frame is on time (Apple's overlap frames: 19.8 ms at a steady 60) sets `res.loose`: after 12 calm seconds the next rung gets a try, at most two failures a visit.
- Hit feel (`hitfx.js`, one 2D canvas over the game, drawn per split-screen view after render): your hits' points rise off
  the dent and stack per target (`pops.damage`, from `Game.dealt` via `onDamaged`), a starburst on chunks, prop points rise
  off the prop instead of the corner list (`addScore` with `at`), WRECKED stamps, rivals' taunts as speech bubbles
  (`shout`; the corner list hides a line whose bubble was on screen; `?nobubbles` = off). Attacker side in
  `Game.hitFeel`: one `sfx.confirm` per frame (pitch climbs a step per hit in a run), rumble, `game.punch(k)` camera
  lean-in (chaseCam), hit-stop `stopT` on big chunks and wreck slow-mo `slowT` (single player only) via `game.timeK(raw)`.
- Air time (`airtime.js`, Pat 2026-12-22): `airTick` per fighter; leave the ground at 6+ m/s, fly .45 s+, land it → points (`100 x secs^1.6`, no combo multiplier)
  and an ink stamp (`pops.air`, `airStamp` in hitfx.js, 72% down the view, one per player). Flip +100, full spin +75, over a rival +50, roof landing half. Blasts, tows,
  respawns don't count. All its lines are in `AIR_LINES`; numbers in `AIR`. Free drive shows the stamp without points. Sound: `sfx.stamp(tier)`.
- Hits you can read in a crowd (reviewer + Pat, 2026-12-22). `Game.focus(by, at, weaponId)` … `focus()` brackets everything a
  truck fires (loadout update, each shot, mines, blasts, `after()` timers): yours, and anything aimed at or within 12 m of a
  player, runs at full level; rivals' own scraps get `fx.dim` = `heard.k` = .5 (thinner smoke, fewer sparks, quieter, always
  positioned). It also sets `truck.using` (the weapon id, for trail colours). Pat rejected lighting up the hit truck's outline and
  naming the weapon under the number (2026-12-22): don't bring them back. A fresh hit gets the starburst and `sfx.confirm`, which bypasses `bus.world` and dips it; damage a truck
  picks up later within 3 s still scores but shows no starburst or ding. Off-screen hits show at the rim with an arrow.
  `trails.js`: one mesh of ribbons behind shots (`LOOK` = colour/width/hang per weapon id; give a new weapon a line there), plus a dot on your slow shots (hitfx). `Game.shotLanded` = the coloured splash for hits and misses.
- Teaching new players (a streamer, 2026-12-20: lost, weapons "do nothing", ramming hurt him): `coach.js` = first-match
  tips on a card under the HUD (each weapon + its button and a how-to line from `HOW`, aim brackets, ramming, special,
  ammo); a tip retires after it's been done in 2 matches (`sloppy.coach`, in SAVE_KEYS); Settings Tips On/Off, `?notips`,
  `__fh.resetCoach()`. `Game.aimOf(f)` = the rival in your sights; hitfx draws corner brackets on it (red while hits land).
  Ramming (`Truck.onCollide`): the truck that brought the closing speed takes ~0.4x, the one it hit ~1.3x, nose-into-side
  better still (`t.ramShare`). `mountWeapons`: saw/ram claim the bumper before nozzles/barrels; a front Rotisserie Ram adds
  its own box collider out to the spike tips (inertia kept) and moves `noseZ` there. Aim help: `AIMED` weapons fire at the
  bracketed rival's middle (roof guns used to sail over low trucks up close). `chaseCam` `s.aimK`: while aiming/firing the
  camera rises 2.2 m and looks 5 m further ahead so the player's own roof sign doesn't hide the target.
  Volume: Music/Effects are sliders (`volSlider`, 5% steps on left/right; SET.music is the gain, max .6; it starts at .18 = 30% on the slider, Pat 2026-12-22).
- Starter matches (PostHog Dec 2026: 85% of first matches closed ~1 min in, 14 of 16 finished ones lost): a solo
  player's first finished match (`STARTER` = 1, Pat's call, `PG.progress().played`) run `starterRules` in app.js whatever the
  settings: 2 min, first to 3, max 3 rivals on easy, calm, never night. game.js `rules.starter`: one rival is the
  `bait` (45% health, no weapons, drives at you; ordinary once wrecked), rivals hit you x.35 and each other x.45, a
  rival needs 5 wrecks, a timeout tied on wrecks goes to you. `?nostarter` = off. match_end now carries player one's
  kills/deaths/dealt/taken/first_hit/first_wreck/first_death/live_secs (also on a closed tab) and `starter`.
- Easier regular matches (Pat 2026-12-27; players won 20 of 81 finished ones): `FAIR` in battle.js, set as `rules.fair` for one player on Easy or Normal outside the Tournament, stories and the warm-up. Rivals hit you x.4 and each
  other x.5, take x1.35 from you, go for you one at a time, need one more wreck than you, and a tie on wrecks is yours. Play now rolls 2-4 rivals (was 2-6). Hard, Tournament, split screen: unchanged.
  An automated beginner (project files `dev-tools/fair-2026-12-27/`) won 9 of 36 before, like real players, and 22 of 36 after.
- First visit (2026-12-22): `firstVisit()` / `straightIn()` in app.js send a new browser from the boot loader into the warm-up match,
  no title, no fly-over (`sloppy.visited`, once). In a site's frame the fly-over holds on "Click to drive" until the game has the
  keyboard; an upright phone waits for the turn. `?title` = off, `?first` = force; scripted browsers get the title. Stats:
  `straight_in`, `title_press` {button}, `rotate_prompt`, `load_ms` on app_open; session_end last_screen 'boot' = left while loading.
- First visit, quicker start (2026-12-28; more new players were leaving on the boot loader): the menus' court and the postcards aren't made at boot then, but by `ensureCourt()` the first time a court screen
  is drawn, and `frame()` draws nothing behind the loading card. Never read `court` or a postcard's canvas on a first visit's way into the match. `load_ms` stops at app_open and misses this part of the start:
  look at the gap from app_open to the first match_start / screen event. Bench: project files `dev-tools/boot-2026-12-28/`.
- Can the player drive yet (2026-12-26, a reviewer: "couldnt move in the first 15 seconds"; cause not proven, all of these were real). `keysLost` (app.js): when the page around the game or another
  window has the keyboard and no pad or finger is in use (`input.hears`), the match waits and `#hClick` says "Click to drive". Playwright fakes focus: turn it off with CDP
  `Emulation.setFocusEmulationEnabled` to test this. `coach.js` `DRIVE` = the driving keys on a card from the 3-2-1 until they've driven. The fly-over is 8.5 s the first time on a lot and its last 4 s after that (`sloppy.flown` = lot ids watched for 1.5 s+; Pat 2026-12-26). Any driving or fire key, or a click, ends the fly-over
  (12 s until you can move otherwise), also when pressed while the lot loads (`intro.skip`). A held key beats a pad axis (pedals resting at full brake); a touch newer than the last pad movement
  brings the on-screen kit back (`touch.at`, `padAt`). match_end: `go_secs` (load to BATTLE!), `first_gas` (BATTLE! to first gas), `keys_lost`.
- Loading (2026-12-22, a reviewer's "long black screen"): never put an outside stylesheet or script in `index.html`'s head. The
  Google Fonts link there kept the page (and the boot loader) unpainted until Google answered. Fonts now live in `src/fonts/`
  (`@font-face` right after the loader script; licences in `public/font-licenses.txt`; latin subset only). Match load: `newGame()` puts up `loadCover`
  (`#mload`) and builds two frames later in `buildMatch()`, so `__fh.game` is not the new match right after `startMatch()`: wait for it.
  The cover's bar follows shader readiness and `frame()` drops it after the match's first drawn frame. The CrazyGames page preloads the app chunk while their SDK starts.
- Loyalty Card on the results screen (`cardstamp.js`, Pat 2026-12-25: its own thing, never points): last of all, after the points and the unlock boxes, a match that earned stamps whooshes the card in to the right of the
  results card (class `loy`; unlocks keep the left, class `unl`; widths `--bw --cw --uw` in index.html share 1000 px) and a rubber
  stamp slams each new one down with a thud (`stampCard`). Newspaper endings: the card lies over the paper and leaves. No new stamp = no card.
  Once stamped (`#results.ready`), a tap / click on it, or R / Y, opens the whole Loyalty Card on this lot's row (Pat 2026-12-26): `openCard` remembers `cardFrom`, `closeCard` goes back to the same
  button. `ended()` = the results card or the Loyalty Card opened from it: the world and the countdown stand still on both, so new code in `frame()` asks that, not `screen === 'results'`.
- Results card (Pat 2026-12-25): the scoreboard is the top three plus the players, wrecks and score only. After a one-off match the buttons are `rNext`, the story offer (the clear second choice: story visits last far longer) and
  `rMore` "Change it up", which opens `rList` (same match, pick lot and truck, title) and stops the clock; B / Esc closes it. Story and tournament keep `rAgain` / `rMenu`.
- Next match countdown (Pat 2026-12-21): the results card's big `rNext` button counts `AUTO_SECS` = 8 down
  (`startAuto`/`tickAuto`/`stopAuto` in app.js), but only once points, unlock boxes and Loyalty Card have all been shown (`auto.tallied`; Pat 2026-12-25). Play now -> `playNow()`, quick match -> `nextLot()` with
  the same seats, tournament win -> next round; none after a tournament loss or the final. Focus leaving the button stops the clock only: the
  button's action lives in `nextGo` (reset in `endGame`), so it still works afterwards (it was lost with the clock until 2026-12-26).
- Menu input (2026-12-26, Pat: "people will just quit"): `nav()` in app.js is the one place a press becomes an action. A press is ignored while the lot is loading, for .6 s after the results card and after an unlock card
  (people are still mashing fire). If the selection sits on a button that's gone, it moves to the screen's `focusDefault` first: a screen that rebuilds its buttons must set the focus after, not before. Keys and sticks held from the last screen
  don't count (`input.settle()`, `heldOn`); an axis that has never been near its middle (pedals) doesn't move menus. The mouse selects only when it really moves (Chrome fires mouseover for a pointer lying still under a new screen).
  B on the results card opens the other choices, never leaves by itself. The pause menu's bottom row is Keep wrecking / Restart / More / Quit; the rest sits behind More in the same place (`pauseMore`, `#pList`; Pat 2026-12-26: "so crowded"): put new pause buttons there (CrazyGames has no notes, so the Loyalty card takes More's spot). "Turn on rumble" stays out front: it only shows when needed, and a line at BATTLE! sends people to it. Start = confirm. New screens need a way out for controller, key, mouse and finger. Tests: project files `dev-tools/menus-2026-12-26/`.
- `progress.js`: unlocks, saved in localStorage `sloppy.progress` through one swappable `store` (`setStore` for a cloud save).
  Each driver's kit (`KITS`): 3 To Go + 3 Dine In from the shared weapons (first of each = starter; the rest open at driver
  levels 2-5, `OPENS_AT`), shown as mystery boxes on the loadout screen (picks[0] = To Go/fire 1, picks[1] = Dine In/fire 2).
  Points per match (`award`) → level + title; results card plays the tally (`tally` in app.js: lines, bar, level-up stamp,
  mystery box → weapon card, new driver card). `HIDDEN` drivers (wurst/lobster/curry after 1/5/10 played, brunch after 3 wins)
  show as ??? + black silhouette. Sealed drivers still fight as rivals. Hook: `__fh.progress` (`resetProgress()`).
  Sealed lots (`LOCKED_LOTS`): the level select's bottom row (camp: play 3, stadium: wreck 15 (`P.wrecks` = human
  wrecks), park: win 1, campus: win 4) shows as a blacked-out "?" postcard with the goal; Play now / Free drive skip
  them, the Tournament still visits them. Unlocks (weapons, then lots, then drivers) play after the tally through
  `reveal.js`: a white takeout clamshell (Pat's photo, SVG in reveal.js) drops in front and rattles over `sfx.unlockRise`, its lid pops open and the card rises out (`sfx.unlockHit`,
  a tone higher per reveal in a row), then shrinks into its small card in the stack. Any key/button skips.
- `metrics.js` + `metrics-config.js`: anonymous play stats to PostHog (raw `/batch/` API, form-encoded so no CORS
  preflight from itch/file://). Off until `METRICS.key` is set; never sends from localhost (add `?stats=dev`) or
  webdriver. `Share stats` setting (`SET.stats`) opts out and deletes the install id. Events: app_open (also `lang`, `tz`, and on CrazyGames `country`
  from their SDK, `cloud.country`: what to translate first), screen (first
  visit per session), match_start, match_end (outcome win/loss/quit/abandoned, secs, fps, slow_pct), session_end,
  stamp ({stamp, level, mode, stamps, card_pct}: a Loyalty Card stamp earned for the first time), card_open ({from: title | pause | results, stamps, card_pct}).
  `__fh.metrics` exposes the queue. Player-facing wording: `PRIVACY.md`.
- Past the fence (`levels/backdrop.js` kit + `levels/horizons.js`, one function per level, called from `Game` right after
  `level.build`; the pier builds its own in `pier.js` because its coastline also shapes the sea floor): land to the
  horizon (`B.land`, hole = the level's floor; it continues the floor's texture tiling unless the floor is a painted map),
  `B.ridge`/`B.hill` mountains and islands, instanced far kinds (`B.place('house', B.spots(...))`), `B.roads` (clipped
  out of the level), `B.traffic`, `B.lights` (night/dusk only). Everything is flagged `userData.backdrop` (no shadows,
  rays, wear, LOD, camera guard). Sky dome is now R = 1900 and the game cameras' far plane 2200; the dome's horizon
  blends into the fog colour. Keep each level's backdrop under ~150k triangles (count them: `__fh.game.S.getObjectByName('backdrop')`).
- Roads that leave a lot (Pat 2026-12-27: no road may just stop past the fence; "none of this work should decrease drivability or getting stuck"): the level draws the road up to its edge, `horizons.js` (pier: `pier.js`) carries it on with
  `B.roads(..., { clip: false })` until the haze has it. Shared numbers are exported by the level (`DRIVE_X`, `PLOWED`, `AVE_X` / `AVE_Z`, `creekX`): move a road there, not in one file. `roadClosed` (wayout.js) = barricades and a sign where it crosses the edge; like everything past `g.bounds`
  it has no collider. `B.roads` `over: true` = lie on the land as its coarse triangles really are (use it on any slope, or hills poke through); `w` may be a function. `B.berms` = banks along a road. `B.place` `foot` = stand a wide trunk on the lowest ground under it.
  Mudlick Hollow's creek leaves through a gap in the hills that opens only past |z| 86. Tests: project files `dev-tools/edges-2026-12-27/`.
- Where a lot ends (`levels/edges.js`, Pat 2026-12-27: chain-link fences are "a little weird"): `LOOKS` = one natural edge per lot id (snowbanks, spoil banks and freight cars, split rail and logs, red ledges, planted bank, hedges and walls), drawn by `naturalEdge(g)` from `horizon()`.
  Nothing there is solid and it all stands past `g.bounds` (which turns trucks back). It hangs in the backdrop group, one or two meshes a side: put into the level it would be welded into one that is always drawn. A road out needs an entry in `k.gaps`; a level passes numbers in `g.edgeInfo`.
  Railyard: tracks and freight cars only along the main line, never across the yard's ends (Pat: "two tracks perpendicular doesn't make sense"). Chain-link is left only beside gates (railyard, desert highway) and in the campus and park.
- Parked cars (`cars.js`, called through `props.junkCar(g, x, z, yaw, color, o)`): 11 real body styles (`CAR_TYPES`; Pat cut the bug, no fender pods;
  `o.type`, `o.mix` weights, `o.junk` = older mix + old dents). Body = one lofted, dentable mesh from the type's side
  profiles (`top`, `belt`, `yb`), painted once per type in white and tinted by colour (windows, seams, arches, grille);
  a crazed-glass copy swaps in on the first hard hit. Small parts are one vertex-coloured mesh, chrome one more.
  Test hook `__fh.parkedCar(game, x, z, yaw, color, { type })`.
- Spray fills puddles (Pat 2026-12-24): `soakPuddle(g, p, vol)` (props.js) spreads a puddle by area, only its scale changes, up to 6.5 m or where the ground stops being level.
  `Game.geyser` feeds its own puddle for as long as it runs, plus any already under the crown (`fed`); one the pipe stands in takes the water itself. A new thing that sprays should call it too. Wide puddles drag less (`drag`).
- Fire rules (props.js Breakable): rams ('crash') never light anything. A damaged car/drum catches only from
  `FIERY` causes (fire, blast, gun, train 'ram') or a burning truck touching it; wood/hay/cloth light only from heat.
  An explosive rammed to bits calls `onDud` (cars: glass out, radiator steam) unless `ramBlast` (fuel drum, propane,
  gas pump, tankers).
- `levels/*.js`: one file per level; `buildings.js` makes crash-through storefront buildings;
  `setpieces.js` level events; `lkit.js` shared level helpers; `sky.js`.
- Physics groups: trucks 4, floor 2, terrain 16, default 1, small debris 8.

- Driving room (2026-12-22): gaps between solid things are truck-wide (6 m+) or shut, never in between; rally's solid
  trunks keep 8.5 m apart; the lake's rink boards and ice slabs break; the campus's stream bed rises to each bridge so a
  wading truck climbs over. Measure with eight wandering bots (no damage, truck-truck contact off) counting nudges/tows.
- Low solid things (Pat 2026-12-23: "roll over them as a speed bump"): a static collider with its top .5-1.1 m up hangs trucks by the belly. Make
  it a `bump()` (lkit.js: only wheels feel it, h <= .5: desert rocks, rally logs) or give it a collider over 1.2 m so bumpers stop cleanly (planters,
  basins, bridge parapets, stadium cannons). `squeezeProps` also spits out any loose thing up to 400 kg under a stopped truck. Test loops must
  `await null` per step or leaning on a post never knocks it over.
- Glancing off scenery (`glance.js`, Pat 2026-12-24, a reviewer: "collision needs some work"). cannon-es applies a friction limit as an impulse, 60x too strong: any 20 degree
  brush on a wall stopped a truck dead. Side contacts between a truck and anything that isn't a truck now get a real limit; `glideTrucks` (postStep) keeps the speed along the wall and turns the nose
  with it, and `t.hop` steps a truck past a corner it caught with the edge of its nose. Over 60 degrees (`GLANCE.square`) is a crash. Truck on truck and belly contacts still have the old strong grip.
  cannon's 'collide' event fires on first touch only: anything that needs "still leaning on it" goes in `Game.pressProps` / `Breakable.pressed`. Posts up to 60 kg fold at a touch.
- Things inside each other: `vetprops.js` moves props placed inside scenery or each other at match start (`g.vetted` lists them). `Game.letPass(b, sec)` = trucks go through b, solid again only
  once none is in it: use it instead of flipping mask bit 4 on a timer. What's been knocked down stays soft and is kicked aside by `puntProps`.
  Tests: project files `dev-tools/collision-test/`. After editing src, restart Vite before patching `Truck.prototype` from a test, or the patch lands on a second copy of the module.
- Knocked-loose props (`release`, props.js `letGo`): the body's centre moves from its foot to its middle on release
  (`settleCentre`; `g.dyn` entry's `off` keeps the picture in step), else wide things sit back down and trucks ghost
  through them. `ownCentre: true` opts out (windmill). Low light ones become hittable again (`solidAgain`). `fall(other, pre)`
  on a Breakable replaces the physics fall: `chainlink.js dropPanel` (park courts) folds the panel flat or slides it over the truck.
- Lake holes (`lake.js`): `h.t` counts down through open (3.4 s), `FREEZE` (2.6 s, frost skin by falling alphaTest), `SCAR`
  (6 s, bears weight). `openK(h)` = how open, `swallows(h)` = can still take a truck. A truck through the ice (`goUnder`, `sink`; `t.sunk`)
  stays a moving body that only touches other trucks (mask 4, wheel rays off) and is steered by velocity, never by position, so trucks jostle on the
  way down; the loop covers `g.wrecks` too (the old truck after its driver respawns).
  Only wrecks sink (Pat 2026-12-28: "too easy to kill yourself"): a live truck gets a `dunk` (`DUNK`): in to the windshield, at most 8 health, never the last of it, fire out, then thrown over the rim on the side `wayOut` picks
  (no other hole, nothing solid). `t.dryT` = can't fall in again for 1.5 s. The stamp "Ice bath" is its own event, `icebath`, not a wreck. Ice grip is the .72 in truck.js.

- Never give `S.fog` another type of fog mid-match (Pat 2026-12-23: 4-5 s of stutter after dying on the lake): `FogExp2` for `Fog` made three build 72 shaders in the frame the
  camera went under. Change the colour and distances of the fog that's there. A level's things that only show up later (holes, fish) go in `g.warmups`: app.js builds their shaders behind the loading card.

- Boost feel (`rush.js`, Pat 2026-12-22: "a stronger sense of speed"; real speeds untouched): one number per player, `rushOf(k)`, 0 cruising to ~1 at full
  boost (springs up with a small overshoot, eases off as the truck slows; x.3 under prefers-reduced-motion). It widens the chase camera
  60 -> 77 degrees while the camera closes in 4 m (so the truck keeps its size), the cab 76 -> 86; tuning in `RUSH`. No shake: Pat called
  that glitchy. `Wind` = one instanced draw of world-fixed specks stretched by the view's own speed, all in the shader, per view in split
  screen; 420 on High, 170 Medium, 60 Low or a struggling machine; the aiming middle stays clear. High only: dirt off the rear tyres (truck.js).
  Pat chose to ship without an edge blur (15-20% of a High boost frame): don't add it back.
- Loyalty Card (Pat 2026-12-22): `stamps.js` = five stamps per lot (60; three until 2026-12-25, never reuse or rename an `id`: saves hold them) (`STAMPS`: name, how-to, and `smash` prop names or an `on` event with a
  `when` test), saved in `sloppy.stamps`; `completion()` = the game out of 100 (stamps 45, weapons 20, drivers 15, lots 10, finished stories 10, counting only what
  has to be earned). `Game.addScore` feeds smashes, `g.stampEvent(name, fighter|null, victim, data)` the rest (null = whichever player last hit
  the victim; rival stamps are off in Free drive). A prop renamed or without points breaks its stamp. Page = `card.js` (title card, pause menu);
  unearned stamps are silhouettes: the `ICON` details of class `d` are hidden. The bars on the left are tabs (Pat 2026-12-26): `cardpages.js` `PAGES` lists each tab's groups and cards (weapons per driver + the special, drivers, lots, story stops), `card.js` draws them all alike, five to a row.
  A new shared weapon needs a picture in `WPN` there; sealed drivers and lots stay "? ? ?". In-game ink stamp: `pops.earned`. Hooks: `__fh.stamps`, `__fh.openCard()`.
- Trees by kind (`trees.js`, Pat 2026-12-27: "only have like 2 types of trees, just varying shades"): `plantTree(g, kind, x, z, s, y)`, 12 `KINDS` that differ in outline (elm vase, oak shelves, ginkgo spokes, birch stems, willow strands,
  poplar spindle, pine plates...). A kind = one recipe in `SPECIES` + its colours in `COL`. Two or three shapes per kind and match, shared by every tree of it (`g.treeShapes`), all in three materials: a third less shape memory in the park than one shape per
  tree. Same trunk box for all kinds, crowns start about 2.3 m up so they don't hide the truck: keep both. In the park `GROVES` / `growsAt` say what grows where; the count and spacing are the old ones (Pat: no level may get harder to drive or easier to get stuck in).
  Tests: project files `dev-tools/trees-2026-12-27/` (line-up, camera under trees, cost against another build).
- Plants that fit each place (`plants.js`, same day): `PLANTS` = small plants by kind (no colliders, trucks lay them flat). A level grows its own in `plants(g, P)`, called after the clutter: `P.drift` (patches), `P.edge` (along the lot's edge), `P.put`.
  `planting()` = one draw per kind, and only what stands within 72 m of a camera is in the list (whole lots cost 130-210k triangles). `bed(g, pts, w)` = a flat ragged strip of sand or mulch. More tree kinds for these lots are in trees.js (palms, saguaro, Joshua, aspen, larch, cottonwood...);
  `plantTree(..., o)` takes name, points, mass, box. Inside the lot only: past `g.bounds` is edges.js and horizons.js. Keep plants off the roads out (pier z -31..-11). School, lake and stadium have none on purpose.
- `gags.js`: school field goals (kicker ramps; the uprights count from 3.35 m up; needs ~18 m/s, so boost), Trading Post fireworks (`g.shopFire`), the pier's coaster
  train (`g.coaster`, cars drop off with a blast or a rammed support), Mill Stream dunks. `level.onBlast` now also gets `by`.
- `gags2.js`: one gag for each other lot, each with a stamp. `magnetCrane` (railyard: feeds parked cars to the crusher, lifts a truck that sits still under it
  2.5 s; `g.crane`), `beehives` (rally; `g.bees`, lost in any `waterAt`), `movieGoers` (drive-in cars honk when blocked), `mallGuard` (`g.guard`, steers by
  `g.clearance`), `iceMachine` (lake rink, leaves `slipT` cells), `waterFight` (camp bell; harmless, `t.soakT` rinses goo), `crowdGift` (stadium; pickup spots with
  `gift: true` start hidden), `pinata` (park, no collider: trucks swing it). A self-driving prop is a `topple` whose static body is moved by `steer()` until it's
  knocked over. Never call these inside `onGround` (it lifts whatever is added, and instanced meshes with it).

- Story mode (`story.js`, Pat 2026-12-22; five stories since 2026-12-24): `STORIES` = five stops per driver (El Jefe, Glaze Daze, Habana 406, Mister Sprinkles,
  Kernel Panic), each with a lot, rivals, seconds and `goals` (wrecks, smash, wreck a named rival, dish, boost, air, points); all lines are placeholders for
  Pat to rewrite. Picked, never forced: menu Single player -> Story, or the `rStory` button beside the countdown on a drop-in results card
  (`offerStory`, stat `story_press`; a won match with that driver counts as stop 1). After the warm-up the two buttons swap (Pat 2026-12-27): the story has the clock, the next regular match is second; `story_press` then carries `main`, and `auto` if the clock pressed it. `st.story` = { id, stop, tries }, borrows BATTLE (`endStory` gives it back), saved in
  `sloppy.story`. Stories open in order (`storyOpen`; a silhouette until then). Difficulty = `HEAT`: a small step up per story, "none of them all that hard" (Pat 2026-12-24);
  each miss in a row quietly eases the next go (`heatOf(id, tries)`). A named rival comes looking for you (`bot.wanted`). `StoryRun.onWreck` is called from `Game.wrecked`:
  that call once sat behind a comment for a day and no named rival could be beaten, so play a `wreck` stop after touching it.
  El Jefe's railyard (2026-12-25, 0 of 7 won by players) was a race to 3 that rivals won by wrecking each other: now `starter` + a goal of 2 wrecks, assists count, 3 min, and it eases on a miss like the rest. Glaze Daze's school stop was the same race and got the same goal. Both carry `bait: true`: the weak, unarmed rival stays weak every time it comes back.
  Jumps (Pat 2026-12-27: "no feedback for if I was just not quite high enough"): in a stop with an `air` goal every try at a marked ramp gets an answer on the landing stamp: "Jump 1 of 3", or a red `StoryRun.missed`
  (too slow / 0.22 of 0.30 sec / on the roof / towed). `offRamp` follows a try from the lip; marked ramps count from `AIR.ramp` = .3 s (cruising, ~16-18 m/s), other hops still need `AIR.min` = .45 s. Other matches are unchanged.
  Same day Pat had all ten stops of the first two stories eased: smaller goals, more time, gentler `HEAT`, except the lake's 6 ice shacks (Pat: "easy to hit").
  An `air` goal makes rally build four extra kickers (`g.jumps`). One retry, then the road moves on; the last stop has to be won. After it the results card counts 15 s to
  "Open the next story": the menu, where `openStory` brings the next card out of the takeout box with Start focused. The menu lays one card open (`storyCard`), the rest are slim.
  First story done opens Curry Up!, the second Last Brunch (if still sealed; `PRIZES`), all five the Inspector (`storyPrize`); each pays its driver `BONUS` points.
  The challenge itself (`storyJob`, `.job` ticket; Pat 2026-12-27: "not clear enough"): on the loading card, in the middle of the fly-over (`#hGoal`), then as a slim banner over the 3-2-1, so skipping the fly-over never hides it. Keep `say` short: it's set in big capitals.
  `StoryRun` polls the goals, `pops.marks` + the radar point at what's left. `dish.js` = Grimsby's Complaint Hotline (10ish hits, bot `guard`s, calls a
  rival in every 28 s; `f.away` = a rival who isn't here yet), placed on open ground of any lot by `openSpot`.
  `window.SLOPPY_STORY_TEST = 1` before app.js = test copy: Story on the title, every stop of an open story open, a button that opens every story, no auto-start.
  Driving `game.update` in a loop from a test needs an `await null` per step: props break in microtasks. Stub WebGL's draw calls in such a test: lots load in seconds.

- Ground and light baked per lot (2026-12-23, Pat asleep: "make graphics better while not sacrificing frame rate"; rule: draws and graphics memory at or below before).
  `sitemap.js`: `buildSiteMap(g)` = one small map per match over the lot (R how open to the sky, G tyre ruts, stains, dry patches), read by the ground shader; a level asks
  for it with `wear(g, w, d, {...})` or `g.siteWear = {...}`, its own marks in `extra(c, W, H, ppm)` ((0, 0) = north-west corner). `bakeGlow(g)` = what lamps, signs and lit
  windows throw on ground, walls and trucks at night / sunset / indoors (`findGlows` in wetlights.js finds them; knocked-over lamps are taken out). So a light source is just a bright
  MeshBasicMaterial: no lights to add. `bulbs.js` = strings of bulbs in one draw.
  `groundExtra` on a floor material = a level's own shader lines (lake `ICE`, `slopes()` in lkit.js = rock and moss on steep terrain).
  `mats.js` `surf(kind, u, v, tint)` = shared boards, siding, shakes, plate, concrete, iron, stone, bark; `roofUV(geo, ridge)` lays shakes level on any pitched roof. `block()` puts
  siding on building-sized walls that are a plain colour (sized in the geometry, so one material per colour and no extra draw). `servicewall.js` = doors, meters, vents, shutters for blank walls from one sheet (`building()` does backs and
  sides by itself). `groundpaint.js` = stall lines and lettering as thin quads (never paint a lot-sized transparent picture: 16 MB). `bank(..., { soil: floorMesh })` draws a hump in the floor's own dirt.
  Grass and tyre marks ask `surfaceSampler` what the ground is: a big see-through painted sheet counts as the ground under it (`veils`). `puddle(..., yaw, silt)`: silt = muddy water colour.
  Ground and wall shaders run on most of the screen, so a new lookup there goes behind a distance or weight test. Time old against new in one browser, frame about; one after the other drifts.
  `backdrop.js` `rocky()` = strata on far mountains. `surface.js` `leafy()` = leaf shading on anything built by `withLeaves`, or `toon(c, { vc: true, leafy: true })` ('pine' = needles; `leaves()` paints both sheets, one channel, shared by every tree); `truckbatch.js` has to carry the flag to its copies.
  `relief.js` bump maps are one channel (R8) and freed at match end; `slimGlow` halves emissive pictures.

- Canyon jump / red rock desert (Pat 2026-12-26: height ideas, "yes to all 5"; the first try, two block mesas, was "the most unnatural thing I've seen": like Arches National Park, part of the land, and everything
  already in the lot stays). `levels/redrock.js`: `landHeight(x, z)` = slickrock bench (`TOP` 6.4 m) swelling out of the dirt along the south side, driveable tongues between the buildings, a wash cut through it (`WASH`, 12.5 m wide)
  that climbs out under a natural arch, plus low stream banks and two whalebacks in the north. Never raise ground under a building. Both sides of the wash have the take-off on the driver's right and a worn-down landing on the left.
  The rock wall and arch are a distance function (`FINS`, `ARCH`, `BLOCKS`) meshed by `nets()`; colliders are slabs that follow its outline at bumper height, so corners must stay smooth and concave (no thin gaps). `outcrop(k)` = the same rock for the far land (horizons.js).
  Cost (Pat's rule: none): the far rock is one mesh per sixth of the compass, minus the sides no camera can see, coarser past 320 m, drawn after the lot (`renderOrder` 44); as four instanced meshes it cost 7% of a frame. The wall is in three lengths.
  A `groundExtra` with `pre` + `skip` leaves out the ground detail it would paint over. Compare two builds with `page/ab.mjs` (one browser, taking turns; the same pair differs by about 4% run to run).
  Physics = one `Heightfield`, dropped to -8 where the ground is flat (the floor carries trucks there; closer up it pushed them out underneath and cost time). A ticker levels noses over the wash and shoves a truck hung on an edge.
  Rivals: `g.floorOf` 0 ground, 1 west, 2 east, `g.routes`; a waypoint with `fast` = flat out, with boost (bot.js). `g.onRock(x, z, pad)` keeps scatter off it.
  The tongues rise at one even grade (`even`, about 24 degrees) and are wide on top, so a truck that stops halfway can pull away again: check with `standing.mjs` after any change.
  Highway and traffic (Pat's notes 2026-12-27: road out of sight both ways, "the extra trucks and cars look blocky and AIish"): `levels/highway.js`. `roadZ(x)` = its centre line, straight past the lot, then winding off between the rocks; the same painted road runs on
  over the far land (`B.roads` with `map`). The hauler, three passing cars (`parkedCar` with `rolling: true`: wheels are one instanced mesh that turns) and `roadGates` (gates in the fence that open for them). Cars brake for trucks and wrecks, honk, pull round, make way for the
  hauler; hit one and it's an ordinary wreck that stays (never rebuilt mid-match). Traffic keeps right. Beyond the floor its height is `g.landAt`. `bigrig.js` = the semi (hauler and the parked one): vertex-coloured, 5-7 draws; thin parts use plain boxes, only the body casts a shadow.
  Keep the way round behind the trading post open. Tests: `page/tr.mjs` (free / block / rigcar / ram / fight), `page/cost7.mjs` (draws and triangles over several seeds: scatter differs between builds, so one seed misleads).
  Every truck clears it unboosted from 45 m back (16-21 m/s at the lip; at 14 about half do): recheck Bill and Dill after touching sizes or top speed. Tests: project files `dev-tools/redrock-2026-12-26/` (drivers go in by name, 'jefe', not by number).

- Railyard (Pat 2026-12-26: "like a real railyard"; no paved road through a fenced yard). `levels/rails.js`: `trackPath` (straights and bends) + `layTracks` (any number of tracks in three draws),
  switches, buffer stops, `trainGate`. Main line z -8 past the depot with the Fry Express on it, through gates in the fence that open with the bells and shut behind the last car; a ladder off its west end to
  sidings z -20 / -32 / -44 with the spare cars, a spur off its east end to the containers (z 14; keep it empty: trucks swing round there). Roads are dirt, `ROADS` in railyard.js, painted into the wear map
  between places that load and unload; keep props off them and off the crossing at x 30. Street gate at (6, 76), shut.
- Railyard container stacks (`levels/stacks.js`, same day: "make it more natural"): sheets of plywood leaned on a stack 2 high x 3 wide, a stack 1 high x 3 wide under them (17 degrees, resting on both edges),
  a 4.9 m gap to a second high stack with the prize, off its end into the yard. You drive on bare container roofs; only the two lips are plywood on pallets. One mesh over one sheet; colliders are a few big
  boxes of a slippery `steel` material (a nose touching a flat top with the usual friction stops a truck dead). Every truck clears the gap from 11 m/s. Three small helps in its tickers: a slow truck's nose
  is held up in the air, back wheels are lifted over the far edge, and one that falls short is tipped out sideways. `STACKS.clear` = where nothing loose may start (run-up and landing too).
  Rivals climb by `g.routes` with `mid` points (bot.js is the garage thread's shared version).
  `ledge.js` `ledges(g)`: trucks hung on an edge get a hop off after .5 s; call it in any level with drops. Pickup kind `special` (silver dome): ammo full, special ready, and
  the next two uses have no wait (`loadout.sigFree`). Rivals don't look for it.
  Tests: project files `dev-tools/height-2026-12-26/`.

- Menu pictures (Pat 2026-12-26: truck menu and title "blurry", "should look reallly really good, first thing people will see"). Causes: the title drew nine to fourteen whole trucks piece by piece (3,600 draw calls, ten
  times a match), which walked the quality ladder down, and the menus shared the match's rung, so a hard fight left the title at half resolution. Now: `buildMenuRungs` / `ladder('menu' | 'play')` in app.js = two
  ladders that never see each other's rung (menus start at the full pixels: 2 on High, 1.5 on Medium and phones, 1.25 on Low; step down only under ~38 fps). `weld.js` `weld(roots)` copies things that never move into one mesh per look (colour in
  the vertices; originals untouched): the court (`court.js`, the nine starter trucks by driver id in `COURT_SPOTS`, never a sealed one) and the garage's workshop set are welded: the title is ~225 draws. The court's shadows are drawn once (`court.fresh` = redraw for that
  many frames; set it if anything in there changes). Its floor light is a painted `lightMap`, the bulbs' reflections one instanced draw. Order matters for speed: trucks, then the block, floor, sky last (`renderOrder`). `menuBoard` shrinks its letters to fit a narrow board.

- Languages (Pat 2026-12-27: "in the same game", "translate everything"): Latin American Spanish, Simplified Chinese, and since 2026-12-28 Indonesian, Vietnamese, Japanese, Brazilian Portuguese and Turkish (the most common among players; Arabic is next and needs right-to-left menus). `i18n.js` picks the browser's first language it knows (`LANGS`); Controls -> Language (`SET.lang`, only saved
  once somebody picks) overrides it. Code stays in English: an observer swaps text on the page as it appears, looked up by its English in `src/i18n/lines.txt` (all languages side by side; `#` = a number, `{}` = a changing piece). English players load none of it and nothing
  watches the page. Everybody else downloads their own language only: `lines.txt?book=es` is cut out of the file at build time (`scripts/langbook.mjs`, a plugin in both Vite configs).
  A new language = its code in `CODES` (langbook.mjs), `LANGS` / `TAG` / `DATES` / `BOOKS` (i18n.js), a line under every English one, and a look at the `:lang()` rules in index.html. `dense()` = no spaces between words (Chinese, Japanese).
  Vietnamese letters aren't in the game's fonts: `i18n/fonts-vi.js` puts other files behind the same font names, for Vietnamese players only; `fonts-tr.js` adds ğ, ş and İ the same way for Turkish.
  Turkish capitals: i becomes İ and ı becomes I, so put translated text into capitals with `upper()` (i18n.js), never `toUpperCase()`. Bungee draws a small i without its dot: `caps()` writes İ there and leaves truck names (`NAMES`) alone; new truck names with an i go in it. A line without a translation shows in English. Canvas text needs `tr()` before drawing (hitfx.js, postcards); anything that cuts a text short translates first (`first()`, `opening()`). Never compare `textContent` with English: remember what you set.
  After changing or adding English run `npm run i18n`: it lists new lines, reworded ones beside their old text, and leftovers; `-- --ok` files code words as not for translating (`ignore.txt`). Content rules (no innuendo, no religion) hold in every language; a pun that doesn't carry gets
  a joke of its own. English on purpose: the logo, truck names, signs painted in the world and on trucks, the drive-in's films. `__fh.i18n.missing()` = English shown so far without a translation. Long Spanish has its own small sizes (`:lang(es)` in index.html); Chinese and Japanese use the player's own fonts.

## Conventions
- Lettering on `paint()` canvases is shrunk to fit by itself (`keepIn`, kit.js; Pat 2026-12-27: letters cut off signs in every lot); `c.bleed = true` turns that off. Slanted words aren't caught.
- Everything is built in code (no external art yet); `MODELS.md` explains how real models would slot in.
- Big edits are done with small Python replace scripts that assert each match is unique.
- Commit messages end with the session's Co-Authored-By / Claude-Session lines.
