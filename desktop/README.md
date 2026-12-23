# Desktop app (for Steam)

The built web game in an Electron window. No game code is different: `main.cjs` serves `dist/` from `app://game`.

- Try it: `npx vite build`, then in here `npm install` and `npm start`. F11 or Alt+Enter = fullscreen. `SLOPPY_WINDOWED=1` starts in a window.
- Pack it: `npm run pack` (or `node pack.mjs darwin-arm64`) puts apps in `out/`.
- Saves: `preload.cjs` copies the game's localStorage to `save/sloppy-rides.json` in the user data folder and reads it back at
  start; the file wins. Point Steam Auto-Cloud at that folder. `SLOPPY_DATA=<folder>` uses another folder (tests).
- Nintendo pads are allowed without a browser chooser, so `sw2.auto()` can connect one by itself (not yet tried on a real pad).
- Mac copies packed on Linux need an ad hoc signature or macOS calls them damaged: `rcodesign sign` (cargo: apple-codesign)
  with JIT entitlements. A release needs a paid Apple developer account and notarization.
- Play stats arrive tagged `build: desktop`.
- Not done: Steam achievements, overlay, a Quit button, fullscreen setting, app icon, Steam Deck check.
