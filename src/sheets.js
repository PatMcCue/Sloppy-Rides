// Painted pictures side by side. Every sign, licence plate, menu board and livery panel is a picture of its own, and a piece with its own
// picture used to be a draw call of its own: about 170 of Central Spork's 450, 66 for the trucks in any lot. Pictures of the same size and kind
// are put here as the layers of one array texture, so their pieces can share a batch (truckbatch.js); which layer a piece reads rides
// along in its colour's alpha (LAYER a step, above the food tile and the mud seat, taken off again before anything else reads it).
// Layers, not an atlas: each keeps its own edges, its own small copies for the distance and its own way of repeating, so nothing bleeds and the
// picture is the same to the pixel. The pictures themselves only go to the graphics card if a piece draws itself again.
//
// A material's painting, its relief (relief.js) and its glow travel together: one layer number for all three.
import * as THREE from 'three';

export const LAYER = 1024; // food tile up to 15, 16 x seat (mud.js) up to 1023
const MAPS = ['map', 'bumpMap', 'emissiveMap'], OTHER = ['alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'lightMap', 'displacementMap'];
const MOST = 128; // layers to a sheet
export const sheetStats = { on: !/[?&]nosheets/.test(globalThis.location?.search || ''), sheets: 0, layers: 0 };

// what has to be the same for two pictures to lie in one array
const kindOf = t => [t.image.width, t.image.height, t.wrapS, t.wrapT, t.magFilter, t.minFilter, t.anisotropy, t.generateMipmaps, t.format, t.type, t.colorSpace, t.flipY, t.premultiplyAlpha].join(',');
const laidOut = t => [t.channel, t.repeat.x, t.repeat.y, t.offset.x, t.offset.y, t.rotation, t.center.x, t.center.y].join(',');
const paper = t => t.isTexture && !t.isVideoTexture && !t.isDataTexture && !t.isRenderTargetTexture && typeof t.image?.getContext === 'function' && t.image.width > 0 && !t.userData.live;
const setOf = m => MAPS.map(k => m[k]?.source.id ?? '-').join('/'); // by picture: textures that share one share a layer
// size: pictures that fit one array. look: those that also repeat the same way, so that one material can read them
function classOf(m) {
  if (!m.map) return null; for (const k of OTHER) if (m[k]) return null;
  let size = '', look = ''; for (const k of MAPS) { const t = m[k]; if (!t) { size += '|-'; continue; } if (!paper(t)) return null; size += '|' + kindOf(t); look += '|' + laidOut(t); }
  return { size, look: size + look };
}

export class Sheets {
  constructor(renderer) { this.R = renderer; this.byClass = new Map(); this.all = []; }
  /** Lay out the pictures of these materials. Pieces whose picture has no company of its own kind stay as they were. */
  plan(mats) {
    if (!sheetStats.on) return; const sizes = new Map();
    for (const m of mats) {
      const c = classOf(m); if (!c || this.byClass.has(c.look)) continue; let S = sizes.get(c.size); if (!S) sizes.set(c.size, (S = new Map()));
      let K = S.get(c.look); if (!K) S.set(c.look, (K = new Map())); const s = setOf(m); if (!K.has(s)) K.set(s, m);
    }
    for (const S of sizes.values()) {
      const list = new Map(); for (const K of S.values()) if (K.size > 1) for (const [s, m] of K) if (list.size < MOST) list.set(s, m);
      if (!list.size) continue; const at = new Map([...list.keys()].map((s, i) => [s, i])), seen = new Map(), mats = [...list.values()], tex = {};
      for (const m of mats) for (const k of MAPS) if (m[k]) seen.set(m[k].source.id, m[k].source.version);
      for (const k of MAPS) if (mats[0][k]) { const same = MAPS.find(j => tex[j] && mats.every(m => m[j].source === m[k].source)); tex[k] = same ? this.twin(tex[same]) : this.stack(mats.map(m => m[k])); } // (a lit sign glows with its own picture)
      // one array on the card, however many ways its pictures are repeated: a texture for each way, all of the same source
      let first = true; for (const [look, K] of S) {
        if (![...K.keys()].some(s => at.has(s))) continue; const m = K.values().next().value, mine = {};
        for (const k in tex) { const T = (mine[k] = first ? tex[k] : this.twin(tex[k])); T.channel = m[k].channel; T.rotation = m[k].rotation; T.repeat.copy(m[k].repeat); T.offset.copy(m[k].offset); T.center.copy(m[k].center); }
        const sheet = { id: 'sheet' + this.all.length, at, seen, tex: mine, layers: first ? at.size : 0 }; first = false; this.byClass.set(look, sheet); this.all.push(sheet); sheetStats.sheets++; sheetStats.layers += sheet.layers;
      }
    }
  }
  twin(T) { const t = T.clone(); t.version = T.version; return t; } // same picture on the card, not a second one
  stack(list) {
    for (const t of list) t.dispose(); // the menus may have had them on the card: never both at once (whoever still draws one by itself sends it again)
    const a = list[0], T = new THREE.DataArrayTexture(null, a.image.width, a.image.height, list.length);
    for (const k of ['wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'format', 'type', 'colorSpace', 'flipY', 'premultiplyAlpha', 'unpackAlignment']) T[k] = a[k];
    T.generateMipmaps = a.generateMipmaps; T.source.dataReady = false; T.needsUpdate = true;
    this.R.initTexture(T); const at = new THREE.Vector3(); T.mipmapsAutoUpdate = false; // the small copies once, after the last layer
    list.forEach((t, i) => { if (i === list.length - 1) T.mipmapsAutoUpdate = true; at.z = i; this.R.copyTextureToTexture(new THREE.Texture(t.image), T, null, at); });
    return T;
  }
  /** Where a material's pictures lie: { sheet, layer }, or null. */
  find(m) {
    if (!this.all.length || !m.map) return null; const c = classOf(m), sheet = c && this.byClass.get(c.look); if (!sheet) return null;
    const layer = sheet.at.get(setOf(m)); if (layer === undefined) return null;
    for (const k of MAPS) if (m[k] && sheet.seen.get(m[k].source.id) !== m[k].source.version) { m[k].userData.live = true; return null; } // painted over since: it keeps to itself from now on
    return { sheet, layer };
  }
  dispose() { for (const s of this.all) for (const k in s.tex) s.tex[k].dispose(); sheetStats.sheets -= this.all.length; for (const s of this.all) sheetStats.layers -= s.layers; this.all.length = 0; this.byClass.clear(); }
}

/** Turn a batch's own material into one that reads a sheet. After surface.js has had its go at it: whatever that adds still finds its marks. */
export function readSheet(mat, sheet) {
  for (const k in sheet.tex) mat[k] = sheet.tex[k];
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) {
    before.call(this, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nflat varying float vSheet;')
      .replace('#include <color_vertex>', `#include <color_vertex>\n#ifdef USE_BATCHING_COLOR\nvSheet = floor(vColor.a / ${LAYER}.0); vColor.a -= vSheet * ${LAYER}.0;\n#else\nvSheet = 0.0;\n#endif`);
    const C = THREE.ShaderChunk, tap = (chunk, name) => C[chunk].replace(`uniform sampler2D ${name};`, `uniform sampler2DArray ${name};`).replace(new RegExp(`texture2D\\( ${name}, (.+?) \\)(?=[.;])`, 'g'), `texture( ${name}, vec3( $1, vSheet ) )`);
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float vSheet;');
    for (const [chunk, name] of [['map_pars_fragment', 'map'], ['map_fragment', 'map'], ['bumpmap_pars_fragment', 'bumpMap'], ['emissivemap_pars_fragment', 'emissiveMap'], ['emissivemap_fragment', 'emissiveMap']]) f = f.replace(`#include <${chunk}>`, () => tap(chunk, name));
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = function () { return key.call(this) + ' sheet'; };
}
