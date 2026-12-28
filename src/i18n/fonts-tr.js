// Turkish: ğ, ş and İ for the game's lettering, under the same font names. Bungee has only capitals, and its small i is a capital I without
// a dot, which is another letter in Turkish (ı): caps() in i18n.js writes those as İ. Permanent Marker has no Turkish letters at all, so it is
// swapped whole for Patrick Hand, as in Vietnamese. Loaded only when the game is in Turkish (setLang in i18n.js). Licences: public/font-licenses.txt
import bungee from '../fonts/tr/bungee.woff2?url';
import shade from '../fonts/tr/bungee-shade.woff2?url';
import rubik from '../fonts/tr/rubik.woff2?url';
import courier4 from '../fonts/tr/courier-prime-400.woff2?url';
import courier7 from '../fonts/tr/courier-prime-700.woff2?url';
import markerL from '../fonts/vi/patrick-hand-latin.woff2?url';
import marker from '../fonts/tr/patrick-hand.woff2?url';

const TR = 'U+11E-11F,U+130,U+15E-15F', LATIN = 'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+2000-206F,U+20AC,U+2122,U+2212';
const face = (name, weight, url, range) => `@font-face{font-family:'${name}';font-weight:${weight};font-display:swap;src:url('${url}') format('woff2');unicode-range:${range}}`;
export const css = [
  face('Bungee', 400, bungee, TR), face('Bungee Shade', 400, shade, TR), face('Rubik', '400 800', rubik, TR),
  face('Courier Prime', 400, courier4, TR), face('Courier Prime', 700, courier7, TR),
  face('Permanent Marker', 400, markerL, LATIN), face('Permanent Marker', 400, marker, TR),
].join('\n');
export const names = ['400 20px Bungee', '400 20px "Bungee Shade"', '400 20px Rubik', '400 20px "Courier Prime"', '700 20px "Courier Prime"', '400 20px "Permanent Marker"'];
export const sample = 'ağşİ';
