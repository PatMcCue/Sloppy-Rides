// Controller-first input. Xbox/PlayStation pads via the browser Gamepad API (standard mapping), keyboard as backup.
//   RT gas · LT brake/reverse · left stick steer · right stick camera · RB weapon 1 · LB weapon 2
//   Y signature · A handbrake · X flip over · Start pause · D-pad/stick + A/B in menus
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const keys = {};
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Tab') e.preventDefault(); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && e.target === document.body) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

let padName = '', prevBtn = [], lastPad = null;
addEventListener('gamepadconnected', e => { padName = e.gamepad.id; });
addEventListener('gamepaddisconnected', () => { padName = ''; });
const dz = (v, d = .15) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);

export const input = {
  get padName() { return padName; },
  get usingPad() { return !!lastPad; },
  // read once per frame
  poll() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const p = pads[0] || null; lastPad = p;
    const btn = i => !!p?.buttons[i]?.pressed, val = i => p?.buttons[i]?.value || 0;
    const k = c => !!keys[c];
    const out = {
      throttle: Math.max(-1, Math.min(1, val(B.RT) - val(B.LT) + (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0))),
      steer: Math.max(-1, Math.min(1, -dz(p?.axes[0] || 0) + (k('KeyA') || k('ArrowLeft') ? 1 : 0) - (k('KeyD') || k('ArrowRight') ? 1 : 0))),
      camX: dz(p?.axes[2] || 0, .2), camY: dz(p?.axes[3] || 0, .2),
      brake: btn(B.A) || k('ShiftLeft') || k('ShiftRight'),
      fire1: btn(B.RB) || k('Space') || k('KeyJ'),
      fire2: btn(B.LB) || k('KeyE') || k('KeyK'),
      special: btn(B.Y) || k('KeyF') || k('KeyL'),
      flip: btn(B.X) || k('KeyR'),
      report: btn(B.BACK) || k('Tab'), // held: show the damage report
    };
    // menu edges: true only on the frame a button goes down
    const now = p ? p.buttons.map(b => b.pressed) : [];
    const edge = i => now[i] && !prevBtn[i];
    const ax = p?.axes[0] || 0, ay = p?.axes[1] || 0;
    this._stickT = (this._stickT || 0) - 1;
    let sx = 0, sy = 0; if (this._stickT <= 0 && (Math.abs(ax) > .6 || Math.abs(ay) > .6)) { sx = Math.abs(ax) > .6 ? Math.sign(ax) : 0; sy = Math.abs(ay) > .6 ? Math.sign(ay) : 0; this._stickT = 14; }
    if (Math.abs(ax) < .3 && Math.abs(ay) < .3) this._stickT = 0;
    out.nav = { left: edge(B.LEFT) || sx < 0, right: edge(B.RIGHT) || sx > 0, up: edge(B.UP) || sy < 0, down: edge(B.DOWN) || sy > 0, ok: edge(B.A), back: edge(B.B), start: edge(B.START), select: edge(B.BACK) };
    prevBtn = now;
    return out;
  },
  rumble(strength = .5, ms = 150) {
    const a = lastPad?.vibrationActuator; if (!a || strength < .05) return;
    try { a.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength * .7) }); } catch (e) { /* not supported */ }
  },
};
