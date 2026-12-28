// Vietnamese: most of the game's lettering has no ế or ữ, so for Vietnamese players the same font names get other files. Bungee and
// Bungee Shade only gain the missing letters; Rubik, Courier Prime and Permanent Marker are swapped whole, as two fonts in one word
// look broken. Loaded only when the game is in Vietnamese (setLang in i18n.js). Licences: public/font-licenses.txt
import bungee from '../fonts/vi/bungee.woff2?url';
import shade from '../fonts/vi/bungee-shade.woff2?url';
import nunitoL from '../fonts/vi/nunito-latin.woff2?url';
import nunito from '../fonts/vi/nunito.woff2?url';
import plexL4 from '../fonts/vi/plex-mono-latin-400.woff2?url';
import plex4 from '../fonts/vi/plex-mono-400.woff2?url';
import plexL7 from '../fonts/vi/plex-mono-latin-700.woff2?url';
import plex7 from '../fonts/vi/plex-mono-700.woff2?url';
import markerL from '../fonts/vi/patrick-hand-latin.woff2?url';
import marker from '../fonts/vi/patrick-hand.woff2?url';

const VI = 'U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,U+1AF-1B0,U+300-301,U+303-304,U+306,U+308-309,U+31B,U+323,U+1EA0-1EF9,U+20AB';
const LATIN = 'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+2000-206F,U+20AC,U+2122,U+2212';
const face = (name, weight, url, range) => `@font-face{font-family:'${name}';font-weight:${weight};font-display:swap;src:url('${url}') format('woff2');unicode-range:${range}}`;
export const css = [
  face('Bungee', 400, bungee, VI), face('Bungee Shade', 400, shade, VI),
  face('Rubik', '400 800', nunitoL, LATIN), face('Rubik', '400 800', nunito, VI),
  face('Courier Prime', 400, plexL4, LATIN), face('Courier Prime', 400, plex4, VI), face('Courier Prime', 700, plexL7, LATIN), face('Courier Prime', 700, plex7, VI),
  face('Permanent Marker', 400, markerL, LATIN), face('Permanent Marker', 400, marker, VI),
].join('\n');
export const names = ['400 20px Bungee', '400 20px "Bungee Shade"', '400 20px Rubik', '400 20px "Courier Prime"', '700 20px "Courier Prime"', '400 20px "Permanent Marker"'];
export const sample = 'aếữđ';
