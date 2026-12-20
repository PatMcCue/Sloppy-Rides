// Entry point of the CrazyGames build only (vite --mode crazygames swaps it in for app.js): the cloud save is pulled
// into localStorage before the game module (which reads its saves at load) runs.
import { initCloud } from './cloudsave.js';
await initCloud();
await import('./app.js');
