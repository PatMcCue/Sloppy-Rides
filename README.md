# Sloppy Rides

**Title screen:** a food truck court at dusk (`src/court.js`). Every truck parks round the edges with its serving window facing in; string lights sag between poles hung with flower baskets; picnic tables are bare wood or white with the paint peeling back to the wood, each with ketchup, mustard and a napkin dispenser. Eighteen people, no two alike, each run a six-stop loop (hang out, read a menu, order, wait for their tray, sit and eat, bin the trash, walk home) that ends where it began, walking the aisles rather than through the tables.

A food truck demolition derby, in the spirit of '90s car-combat games but with its own cast: ten food trucks fighting in eight places that were never meant for it. Built with three.js (cartoon shading, bloom) and cannon-es (physics), bundled with Vite.

## Play
```
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```
Menus: pick a lot, pick a driver (each brings their own truck), bolt on two of seventeen weapons, then wreck. First to 5 wrecks, or the most after 5 minutes.

**Tournament:** one driver through all eight lots in a row, rivals getting sharper each round. Lose a round and you can retry that lot. Win the last one (Fry Gulch) and the County Fryer runs your driver's ending; champions get a star on the driver select. Quick matches no longer show endings. The final round brings a boss: **The Health Inspector** (`src/vehicles/inspector.js`), a county step van with armor plates, a giant CLOSED rubber stamp on the push bar and a grade-C clipboard on the roof. Half damage taken, hunts the player, and his Citation stamp locks your weapons for 4.5 seconds.


**Unlockable driver:** win any Tournament and the Health Inspector (retired) joins the roster as an 11th driver, with a little less armor than the boss version and his own newspaper ending. Until then a locked "???" slot sits on the driver select.

**Driver photos:** `src/portraits.js` draws every driver's permit ID photo in canvas 2D (flat colour, heavy ink line, the county's sad blue backdrop with a height chart). They show on the driver select permit and as a small photo in the health panel during a match.
**2 players:** split screen, side by side. Each player picks a driver and two weapons, then the two of them share the lot with two rivals. Two controllers give each player one; with one controller, player 1 takes the keyboard; with none, player 1 uses WASD + Space/E/F/Tab and player 2 the arrows + , . / and \\. Each half has its own camera, glow pass, HUD, radar and damage report, and the sun's shadow box follows each player for their half.

**Power-ups:** each match two restock crates are swapped for a Jolt Java quad espresso (5 s speed boost) and a roll of Foil-Tuff (9 s of three-quarters-off damage, the truck wrapped in crinkled foil). Rivals grab them when they're close. **Settings** has Rivals: Easy / Normal / Hard.

**HUD:** hold Tab / View / Share / − for the damage report. The radar (bottom left) turns with the camera: rival arrows (pinned to the rim when out of range), oil and ammo pickups, and red rings where something is about to land.

**Controller first.** Any controller the browser sees as a gamepad: Xbox, PlayStation, Switch / Switch 2 Pro over USB or Bluetooth. Press a button on it once the page is open. `Controls & controller check` on the title screen lights up each button as you press it.

| | Controller | Keyboard |
|---|---|---|
| Gas / brake-reverse | RT / LT | W / S |
| Steer | left stick | A / D |
| Look around | right stick | |
| Weapon 1 / 2 | RB / LB | Space / E |
| Signature move | Y | F |
| Handbrake | A | Shift |
| Flip back over | X | R |
| Damage report | View | Tab |
| Pause | Menu | Esc |

`testlot.html` is the crash bay: one truck and buttons to ram it, rocket it and drop it, for tuning dents and breakable parts.

## Code map
- `src/app.js`: menus, the garage showroom, chase camera, HUD, main loop
- `src/game.js`: a match: physics world, fighters, respawns, scoring, explosions
- `src/truck.js`: drivable, dentable truck; parts loosen, swing and rip off; repairs; respawn ghosting
- `src/vehicles/`: the ten trucks (`eljefe`, `sprinkles`, `brisket`, `glaze`, `dill`, `kernel`, `wurst`, `lobster`, `curry`, `brunch`) on a shared parts kit (`vkit.js`)
- `src/roster.js`: drivers, bios, stats, signature moves
- `src/weapons.js`: the 17 weapons, mounting, and the per-truck loadout
- `src/bot.js`: rival drivers
- `src/pickups.js`: fry oil (repairs) and restock crates (ammo)
- `src/props.js`: everything in a level that dents, burns, sprays or explodes
- `src/levels/railyard.js`: Sloppy Junction (switching yard, depot, water tower; the Fry Express runs through on the north track about once a minute, with crossing bells and lights for warning)
- `src/levels/setpieces.js`: the signature event for the high school, rally, mall, drive-in and pier, each a timed state machine that telegraphs first (message, sound, red rings)
- `src/levels/school.js`: Fightin' Frycooks High (stadium, drivable bleachers, three-level school with roof access, student lot, auto shop) The football-field sprinklers come on every so often and make the turf slick.
- `src/levels/rally.js`: Mudlick Hollow (rolling terrain, crest jumps, creek ford, farm, picnic ground, forest) A crop duster buzzes the stage and drops fertilizer sacks onto red target rings.
- `src/levels/pier.js`: Vinegar Pier (boardwalk shops, wooden roller coaster, carousel, bumper cars, a pier on stilts over open water that wrecks anything that falls in) A fireboat parks off the pier and sweeps a water cannon across the deck.
- `src/levels/drivein.js`: Twin Spud Drive-In (two working movie screens, humped parking rows with speaker posts, snack shack, projector booth, playground) The midnight fireworks show, with misfires landing on red target rings.
- `src/levels/mall.js`: Crinkle Cut Commons (rainy night outside a dead mall: storefront strip, fountain plaza, parking garage with a roof deck, cart corrals) Black Friday doorbuster: the doors open and a stampede of shopping carts pours out.
- `src/levels/lake.js`: Lake Schmaltz (frozen lake where the ice is slippery and explosions blow holes in it that you can fall through: ice-fishing shacks, hockey rink, pressure ridge ramps, fish-fry tent)
- `src/levels/desert.js`: Fry Gulch (desert truck stop: a big rig barrels down the highway every minute or so, gas pumps that explode, diner, motel, dry wash with a bridge, tumbleweeds, dust devils)
- `src/levels/sky.js`: skies (gradient, sun or moon, clouds, stars, birds) and rain or snow
- `src/levels/lkit.js`: level helpers: blocks, ramps at any height, painted facades, terrain (heightfield + height lookup)
- `src/audio.js`: all sound, synthesised live: positional effects, reverb, per-truck engines with a gearbox, tyre squeal, original music per level
- `src/bake.js`: welds static meshes that share a look into one, to keep draw calls down
- `MODELS.md`: how to replace the code-built trucks with real 3D models

## Fire and quirks
- Wood, hay, plastic and canvas props catch fire from blasts and flamethrowers, blacken as they burn, spread to anything flammable nearby, then cave in and smoulder. Big blasts leave burning patches on the ground. Props sound like what they're made of (`matFor` in `src/props.js`).
- `src/quirks.js` scatters silly interactive things around each level, on open ground near the pickups: tube men that deflate, bouncy castles and mattress piles that launch you, a strongman bell that rates your ram, gumball machines that spill, wandering cows you can tip, and pitching machines that throw baseballs at the nearest truck. `PLAN` says which level gets what.

## Detail pass
`src/detail.js` runs on every level after it's built: a fine world-space grain on large ground surfaces (off on Low graphics), instanced ground clutter picked per level (weeds, grass, wildflowers, pebbles, rocks, litter, dropped fries, popcorn, shells, rail spikes, snow lumps, sagebrush; scaled down on Medium/Low), and soft contact shadows under every prop, quirk and truck.

## Buildings (src/levels/buildings.js)
`building(g, opts)` makes a storefront building: 3D windows with sills, AC units and flower boxes, cornices, parapets, rooftop vents, fire escapes and ghost signs. Each ground-floor shop has glass you can drive through, a themed interior (arcade, laundromat, diner, classroom, auto shop, motel room…) and loose furniture that goes flying. The glass never stops a truck; it shatters as you pass, and the shop is open-fronted so you can always back straight out. Used by the mall, high school, drive-in, lake lodge and desert truck stop.

Every truck also gets a generated underbody (frame, axles, driveshaft, fuel tank, muffler) from `underbody()` in truck.js.
