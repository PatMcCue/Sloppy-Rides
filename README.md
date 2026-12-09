# Sloppy Rides (working title: Fry Hard)

Cartoon vehicular combat in the browser: food trucks, demolition-derby physics, gritty explosions.

- `npm install` then `npm run dev` to play locally, `npm run build` to build into `dist/`.
- `src/main.js`: the test lot (scene, crash tests, camera)
- `src/truck.js`: drivable, breakable truck (physics, dents, parts that fly off)
- `src/eljefe.js`: El Jefe, the first truck, built in code
- `src/kit.js`: cartoon materials, outlines, the dent and scorch maths
- `src/fx.js`: explosions, smoke, sparks, synthesised sound
- `public/arena.html`: the original single-file arena prototype
- `MODELS.md`: how to make 3D models that plug into the damage system

Built with three.js, cannon-es and Vite.
