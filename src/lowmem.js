// Phones and tablets have far less memory to give a browser tab than a laptop, and iOS kills the whole page (Safari
// and Chrome on iPhone alike: both are WebKit) the moment it goes over, with no warning and no error to catch.
// A match used ~1.2 GB on Low graphics (2026-12-20, Pat's iPhone died in every match on itch), so on these devices
// the game keeps its painted textures small and lets go of what the menus hold while a match runs.
// ?lowmem forces it on a desktop for testing, ?nolowmem turns it off.
const q = location.search, ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const phone = ios || /Android|Mobi/.test(ua) || matchMedia('(pointer: coarse)').matches;
export const LOWMEM = /[?&]lowmem\b/.test(q) || (!/[?&]nolowmem\b/.test(q) && (phone || (navigator.deviceMemory || 8) <= 4));
export const IOS = ios, PHONE = phone;
// Textures painted in code (signs, liveries, wallpaper, painted lot markings) over 512 px are kept at half size on
// these devices (a quarter of the memory): 2048 -> 1024, 1024 -> 512. A phone screen never shows them bigger.
export const texSide = m => LOWMEM && m > 512 ? Math.max(512, m >> 1) : m;
// draw a canvas painted at full size down into a smaller one, so the big one can be dropped (the drawing code keeps
// its own coordinates). Returns the canvas to use.
export function shrinkCanvas(c) {
  const m = Math.max(c.width, c.height), to = texSide(m); if (to >= m) return c;
  const k = to / m, s = document.createElement('canvas');
  s.width = Math.max(1, Math.round(c.width * k)); s.height = Math.max(1, Math.round(c.height * k));
  const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s.width, s.height);
  c.width = c.height = 0; // hand the big backing store back now rather than whenever the collector gets to it
  return s;
}
