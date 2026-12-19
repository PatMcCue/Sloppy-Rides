// Nintendo Switch 2 Pro Controller over USB-C, for Chrome and Edge.
// The pad stays silent until it gets a vendor handshake on its second USB interface (a bulk pipe), which browsers
// never send. So: WebUSB sends the handshake, then WebHID reads its input reports, and we hand the game a
// gamepad-shaped object with the standard (Xbox-position) layout. Bluetooth uses a different protocol and isn't covered.
// Protocol from SDL's HIDAPI Switch 2 driver (src/joystick/hidapi/SDL_hidapi_switch2.c, zlib licence).
const VID = 0x057e, PID = 0x2069, REPORT_PRO = 0x09;
const match = d => d.vendorId === VID && d.productId === PID;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// sent in order after the calibration reads, each answered by a short reply
const INIT = [
  [0x07, 0x91, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00],
  [0x0c, 0x91, 0x00, 0x02, 0x00, 0x04, 0x00, 0x00, 0x27, 0x00, 0x00, 0x00], // feature output mask
  [0x11, 0x91, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00],
  [0x0a, 0x91, 0x00, 0x08, 0x00, 0x14, 0x00, 0x00, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x35, 0x00, 0x46, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  [0x0c, 0x91, 0x00, 0x04, 0x00, 0x04, 0x00, 0x00, 0x27, 0x00, 0x00, 0x00], // enable feature output
  [0x01, 0x91, 0x00, 0x0c, 0x00, 0x00, 0x00, 0x00],
  [0x01, 0x91, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00],
  [0x08, 0x91, 0x00, 0x02, 0x00, 0x04, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00],
  [0x03, 0x91, 0x00, 0x0a, 0x00, 0x04, 0x00, 0x00, REPORT_PRO, 0x00, 0x00, 0x00], // report format: Pro
  [0x03, 0x91, 0x00, 0x0d, 0x00, 0x08, 0x00, 0x00, 0x01, 0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], // start input
  [0x09, 0x91, 0x00, 0x07, 0x00, 0x08, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00], // player 1 light
];

// 9 bytes of packed 12-bit values: neutral x/y, then how far it reaches up/right, then down/left
function parseStick(b, o) {
  const n0 = b[o] | (b[o + 1] & 0x0f) << 8, n1 = b[o + 1] >> 4 | b[o + 2] << 4;
  const x0 = b[o + 3] | (b[o + 4] & 0x0f) << 8, x1 = b[o + 4] >> 4 | b[o + 5] << 4;
  const m0 = b[o + 6] | (b[o + 7] & 0x0f) << 8, m1 = b[o + 7] >> 4 | b[o + 8] << 4;
  const okN = n => n > 1200 && n < 2900, okR = r => r > 600 && r < 2000; // anything else isn't a real calibration
  if (!okN(n0) || !okN(n1) || !okR(x0) || !okR(x1) || !okR(m0) || !okR(m1)) return null;
  return { x: { n: n0, max: x0, min: m0 }, y: { n: n1, max: x1, min: m1 } };
}

const btn = () => ({ pressed: false, touched: false, value: 0 });
const DEFAULT_RANGE = 1600; // used until calibration is read: about how far a stick travels from its rest point

export const sw2 = {
  status: '',      // a line for the controls screen
  pad: null,       // gamepad-shaped object once input is flowing
  get supported() { return !!(navigator.usb && navigator.hid); },
  get allowed() { // the page might sit in a frame that isn't allowed USB/HID
    const pp = document.permissionsPolicy || document.featurePolicy;
    try { return !pp || (pp.allowsFeature('usb') && pp.allowsFeature('hid')); } catch (e) { return true; }
  },
  get live() { return !!this.pad && performance.now() - this._last < 1500; },
  _usb: null, _hid: null, _last: -1e9, _cal: { l: null, r: null }, _busy: false, _other: 0,

  // a click on "Connect": ask for whichever permission is still missing (each needs its own click), then wake the pad
  async connect() {
    if (!this.supported) { this.status = 'This browser has no USB access. Use Chrome or Edge.'; return; }
    if (!this.allowed) { this.status = 'USB is blocked inside the Claude page. Open the downloaded Sloppy Rides.html file in Chrome instead.'; return; }
    try {
      if (!this._usb) {
        this._usb = (await navigator.usb.getDevices()).find(match) || await navigator.usb.requestDevice({ filters: [{ vendorId: VID, productId: PID }] });
        await this._wake();
      }
      if (!this._hid) {
        const have = (await navigator.hid.getDevices()).find(match);
        if (have) await this._listen(have);
        else if (navigator.userActivation?.isActive !== false) { const [d] = await navigator.hid.requestDevice({ filters: [{ vendorId: VID, productId: PID }] }); if (d) await this._listen(d); }
        else { this.status = 'Woken up. Click Connect once more to let the game read its buttons.'; return; }
      }
      if (!this._hid) this.status = 'Click Connect once more and pick the controller to let the game read its buttons.';
    } catch (e) {
      this.status = /NotFound|No device selected/i.test(e.message || e.name) ? 'No controller picked. Plug it in with a USB-C cable and try again.'
        : /SecurityError|permissions policy|disallowed/i.test(e.message + e.name) ? 'USB is blocked inside the Claude page. Open the downloaded Sloppy Rides.html file in Chrome instead.'
        : 'Could not connect: ' + (e.message || e);
    }
  },

  // no prompts: reconnect to a pad this site was already allowed, on load and whenever it's plugged back in
  async auto() {
    if (!this.supported || !this.allowed) return;
    try {
      const u = (await navigator.usb.getDevices()).find(match), h = (await navigator.hid.getDevices()).find(match);
      if (u && !this._usb) { this._usb = u; await this._wake(); }
      if (h && !this._hid) await this._listen(h);
    } catch (e) { /* stays manual */ }
  },

  async _wake() {
    if (this._busy) return; this._busy = true;
    const d = this._usb;
    try {
      this.status = 'Waking the controller…';
      if (!d.opened) await d.open();
      if (!d.configuration) await d.selectConfiguration(1);
      const iface = d.configuration.interfaces.find(i => i.interfaceNumber === 1);
      if (!iface) throw new Error('no config interface');
      if (!iface.claimed) await d.claimInterface(1);
      const eps = iface.alternate.endpoints.filter(e => e.type === 'bulk');
      const out = eps.find(e => e.direction === 'out')?.endpointNumber, inn = eps.find(e => e.direction === 'in')?.endpointNumber;
      if (!out || !inn) throw new Error('no bulk endpoints');
      // one read in flight at a time; a reply that's late is picked up by the next wait
      let pending = null;
      const recv = async (ms = 200) => {
        pending ||= d.transferIn(inn, 128).then(r => { pending = null; return r.data ? new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength) : null; }, () => { pending = null; return null; });
        return Promise.race([pending, sleep(ms).then(() => null)]);
      };
      const send = async bytes => { await d.transferOut(out, new Uint8Array(bytes)); return recv(); };
      const flash = async addr => send([0x02, 0x91, 0x00, 0x01, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, addr & 255, addr >> 8 & 255, addr >> 16 & 255, addr >>> 24]);
      // stick calibration: factory first, then the player's own calibration from the console if there is one
      for (const [k, fac, user] of [['l', 0x13080, 0x1FC040], ['r', 0x130C0, 0x1FC080]]) {
        const f = await flash(fac); if (f && f.length >= 0x10 + 0x31) this._cal[k] = parseStick(f, 0x10 + 0x28) || this._cal[k];
        const u = await flash(user); if (u && u.length >= 0x10 + 0x0b && u[0x10] === 0xb2 && u[0x11] === 0xa1) this._cal[k] = parseStick(u, 0x10 + 2) || this._cal[k];
      }
      for (const c of INIT) await send(c);
      this.status = this._hid ? 'Connected.' : 'Woken up.';
    } catch (e) {
      this.status = /claim|Unable to claim|in use/i.test(e.message) ? 'Another app (Steam?) is using the controller. Quit it and try again.' : 'Could not wake the controller: ' + e.message;
      throw e;
    } finally { this._busy = false; }
  },

  async _listen(h) {
    if (!h.opened) await h.open();
    this._hid = h;
    const pad = this.pad = {
      id: 'Nintendo Switch 2 Pro Controller (USB, Vendor: 057e Product: 2069)', index: 99, mapping: 'standard', connected: true, timestamp: 0,
      buttons: Array.from({ length: 17 }, btn), axes: [0, 0, 0, 0], vibrationActuator: null,
    };
    h.addEventListener('inputreport', e => {
      // with report ids the id comes separately; without, it's the first byte
      const v = e.data; let o; const D = this.diag; D.ids[e.reportId] = (D.ids[e.reportId] || 0) + 1; D.n++;
      if (e.reportId === REPORT_PRO) o = -1; else if (e.reportId === 0 && v.byteLength && v.getUint8(0) === REPORT_PRO) o = 0; else { this._other = e.reportId; return; }
      const b = i => i + o < v.byteLength ? v.getUint8(i + o) : 0;
      D.b3 = b(3); D.b4 = b(4); D.len = v.byteLength;
      this._decode(pad, b); this._last = pad.timestamp = performance.now();
      if (!/Connected/.test(this.status)) this.status = 'Connected.';
    });
    this.status = this._usb ? 'Connected. Press a button.' : 'Listening… plug it in by USB-C.';
  },

  // SDL's HandleSwitchProState, in Gamepad API "standard" positions (index 0 is the bottom face button, B on this pad)
  _decode(pad, b) {
    const b3 = b(3), b4 = b(4), b5 = b(5), set = (i, on) => { const x = pad.buttons[i]; x.pressed = x.touched = on; x.value = on ? 1 : 0; };
    set(0, b3 & 0x01); set(1, b3 & 0x02); set(2, b3 & 0x04); set(3, b3 & 0x08);
    set(4, b4 & 0x10); set(5, b3 & 0x10); set(6, b4 & 0x20); set(7, b3 & 0x20); // L R ZL ZR (the triggers are on/off)
    set(8, b4 & 0x40); set(9, b3 & 0x40); set(10, b4 & 0x80); set(11, b3 & 0x80); // − + sticks
    set(12, b4 & 0x08); set(13, b4 & 0x01); set(14, b4 & 0x04); set(15, b4 & 0x02); set(16, b5 & 0x01); // d-pad, Home
    const ax = (raw, c, flip) => {
      c ||= { n: 2048, max: DEFAULT_RANGE, min: DEFAULT_RANGE };
      let v = raw - c.n; v = v < 0 ? v / c.min : v / c.max; v = Math.max(-1, Math.min(1, v));
      return flip ? -v : v;
    };
    const { l, r } = this._cal;
    pad.axes[0] = ax(b(6) | (b(7) & 0x0f) << 8, l?.x); pad.axes[1] = ax(b(7) >> 4 | b(8) << 4, l?.y, true); // the pad reports up as larger; the Gamepad API wants up negative (as SDL does)
    pad.axes[2] = ax(b(9) | (b(10) & 0x0f) << 8, r?.x); pad.axes[3] = ax(b(10) >> 4 | b(11) << 4, r?.y, true);
  },

  // Rumble, 0..1 for each motor: strong = the low-frequency side, weak = the high. The pad's HD rumble wants a fresh
  // report every ~12 ms while it should keep going (it stops by itself if they stop coming), so a timer streams them
  // while either motor is on, then sends one "off". Report 0x02, as SDL's UpdateRumble: a sequence byte, then five
  // bytes of packed frequency/amplitude per side (left at 0, right repeated at 0x10). Amplitudes are capped where SDL
  // caps them (29000 of 65535): past that the motors get loud enough to worry about.
  rumble(strong, weak) {
    const lo = Math.round(Math.max(0, Math.min(1, strong)) * 29000), hi = Math.round(Math.max(0, Math.min(1, weak)) * 29000);
    const r = this._rum; r.lo = lo; r.hi = hi;
    if ((lo || hi) && !r.timer && this._hid) { r.timer = setInterval(() => this._rumbleSend(), 12); this._rumbleSend(); }
  },
  _rum: { lo: 0, hi: 0, seq: 0, timer: 0, busy: false, fails: 0 },
  _rumbleSend() {
    const r = this._rum, h = this._hid;
    if (!h || r.fails > 20 || !this.live) { clearInterval(r.timer); r.timer = 0; return; } // input stopped coming: don't keep writing to it
    if (r.busy) return; // the last one is still going out: skip a beat rather than queue them up
    const d = new Uint8Array(63), hf = 0x187, lf = 0x112, ha = r.hi, la = r.lo; // SDL's default frequencies
    d[0] = 0x50 | (r.seq++ & 0x0f);
    d[1] = hf & 0xff; d[2] = (ha >> 4 & 0xfc) | (hf >> 8 & 0x03); d[3] = (ha >> 12 | lf << 4) & 0xff; d[4] = (la & 0xc0) | (lf >> 4 & 0x3f); d[5] = la >> 8 & 0xff;
    d.copyWithin(0x10, 0, 6);
    const last = !ha && !la; if (last) { clearInterval(r.timer); r.timer = 0; }
    r.busy = true; this.diag.sent++;
    h.sendReport(0x02, d).then(() => { r.fails = 0; this.rumbleOk = true; }, e => { r.fails++; this.rumbleErr = e.message || String(e); if (r.fails === 3) console.warn('Switch 2 rumble report refused:', this.rumbleErr); }).finally(() => { r.busy = false; });
  },
  rumbleOk: false, rumbleErr: '',
  diag: { n: 0, ids: {}, b3: 0, b4: 0, len: 0, sent: 0, rewakes: 0 }, // for the test readout: input reports by id, last button bytes, rumble reports sent

  _drop(kind) {
    if (kind === 'usb') this._usb = null;
    if (kind === 'hid') { this._hid = null; this.pad = null; clearInterval(this._rum.timer); this._rum.timer = 0; }
    if (!this._usb && !this._hid) this.status = 'Unplugged.';
  },
};

if (sw2.supported) {
  navigator.usb.addEventListener('connect', e => { if (match(e.device)) { sw2._usb = e.device; sw2._wake().catch(() => {}); } });
  navigator.usb.addEventListener('disconnect', e => { if (match(e.device)) sw2._drop('usb'); });
  navigator.hid.addEventListener('connect', e => { if (match(e.device) && !sw2._hid) sw2._listen(e.device).catch(() => {}); });
  navigator.hid.addEventListener('disconnect', e => { if (match(e.device)) sw2._drop('hid'); });
  sw2.auto();
  // a pad that was streaming and went quiet for over half a second (it happened once mid-match with rumble on, and
  // gas and brake died): stop the rumble and send the wake-up sequence again, at most every 3 s
  let lastWake = 0;
  setInterval(() => {
    const quiet = performance.now() - sw2._last;
    if (!sw2._hid || !sw2._usb || sw2._busy || sw2._last < 0 || quiet < 600 || quiet > 60000 || performance.now() - lastWake < 3000) return;
    lastWake = performance.now(); sw2.diag.rewakes++; sw2.rumble(0, 0); clearInterval(sw2._rum.timer); sw2._rum.timer = 0;
    sw2._wake().catch(() => {});
  }, 250);
}
