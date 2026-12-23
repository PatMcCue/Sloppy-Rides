# Recorded sound effects (optional)

Drop `.ogg`, `.mp3`, `.wav` or `.m4a` files into a folder here named for the group, and the next build picks
them up (Vite bundles them; no list to edit). Each hit picks a random file from its group and nudges its pitch,
and the synthesised layers in `audio.js` still play underneath, so three to six files per group is plenty.

In the repo now: 25 metal hits from Kenney's Impact Sounds pack (CC0, see `KENNEY-LICENSE.txt`; credit is
optional but nice: "Impact sounds by Kenney, kenney.nl").

Every group and where its files came from: `CREDITS.md`.

Groups the game uses now:
- `metal-heavy/`: truck-on-truck rams and big hits on metal props (dumpsters, rail cars)
- `metal-light/`: lighter knocks on metal (signs, bins, railings)
- `metal-scrape/`: sideswipes, steel dragging on steel (empty for now)
- `metal-crash/`, `debris/`, `sub/`: big truck hits, stuff landing after, low-end boom
- `explosion/` (the sharp bang), `blast/` (the body), `blast-deep/` (big low ones), `thunder-roll/` (echo), `fire-roar/` (burning fuel, a loop): dealt into eight kinds of
  blast by `BLASTS` in `audio.js`. A blast must hit in its first 0.3 s: no risers or whooshes, and no long hiss (treble is rolled off in `blast/`)
- `crowd/`: the Tater Dome crowd: cheers on big crashes, claps in the ambience
- `foliage/`, `swish/`, `wood-heavy/`: bushes run over, trees rammed and felled (leaves, branches, the trunk thunk)
- `glass/`, `wood/`, `stone/`, `hit/`, `splash/`, `launch/`, `firework/`: what their names say
- `splat/`, `paper/`: a vendor cart bursting (the food hitting the ground, napkins and paper cones)

Only add files you are allowed to ship: CC0 (Kenney, CC0-filtered Freesound) is simplest. Keep each file
short (under ~1.5 s) and mono; OGG at ~96 kbps keeps a group to a few hundred KB.
When republishing the artifact, the bundled sound files appear in `dist/assets/` and must be included too.
