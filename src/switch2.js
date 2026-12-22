// Nintendo Switch 2 Pro Controller over USB-C, for Chrome and Edge.
// The pad stays silent until it gets a vendor handshake on its second USB interface (a bulk pipe), which browsers
// never send. So: WebUSB sends the handshake, then WebHID reads its input reports, and we hand the game a
// gamepad-shaped object with the standard (Xbox-position) layout. Protocol from SDL's HIDAPI Switch 2 driver
// (src/joystick/hidapi/SDL_hidapi_switch2.c, zlib licence).
// Bluetooth: the pad speaks Bluetooth LE with Nintendo's own GATT services (not HID over GATT), so no OS or browser sees it
// as a gamepad. Web Bluetooth can: the Pro's input characteristic sends report 0x09 (minus its id byte) and commands go
// to the command characteristic with transport byte 0x01. Layout from ndeadly's switch2_controller_research.
// Game frames on portals (CrazyGames, itch) don't allow USB/HID/Bluetooth: there a blank helper window (see helper()) lends
// the game its navigator.
const VID = 0x057e, PID = 0x2069, REPORT_PRO = 0x09;
const match = d => d.vendorId === VID && d.productId === PID;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const NINTENDO_BT = 0x0553; // Bluetooth company id in the pad's advertisements
const BLE = { svc: 'ab7de9be-89fe-49ad-828f-118f09df7fd0', svc0: '00c5af5d-1964-4e30-8f51-1956f96bd280', input: '7492866c-ec3e-4619-8258-32755ffcc0f8',
  cmd: '649d4ac9-8eb7-4e6c-af44-1ea54fe5f005', resp: 'c765a961-d9d8-4d36-a20a-5315b111836a', rumble: 'cc483f51-9258-427d-a939-630c31f72b05' };
const HELPER_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Sloppy Rides · controller helper</title><style>
html,body{margin:0;background:#140d18;color:#f6ecd6;font:15px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}main{padding:18px 22px}
h1{font:800 20px system-ui,sans-serif;margin:0 0 6px;color:#ffc23a}p{margin:6px 0}.btns{display:flex;gap:10px;margin:14px 0 10px}
button{font:700 15px system-ui,sans-serif;padding:11px 16px;border-radius:10px;border:3px solid #f6ecd655;background:#d8392b;color:#fff;cursor:pointer;flex:1}
button.alt{background:#2a1d30}button:hover{border-color:#ffc23a}#status{min-height:2.9em;color:#9be37a;font-weight:600}#status.warn{color:#ff8a6a}small{opacity:.7}
</style></head><body><main id="sloppyHelper"><h1>Switch 2 controller helper</h1>
<p>The game sits inside a page that isn't allowed USB or Bluetooth. This little window is, so it connects the controller for the game.</p>
<div class="btns"><button id="usb">USB-C cable</button><button id="bt" class="alt">Bluetooth</button></div><p id="status"></p>
<p><small><b>USB-C:</b> plug it in, click <i>USB-C cable</i>, pick the controller (Chrome may ask twice).<br>
<b>Bluetooth:</b> hold the small round button on top until the lights run, click <i>Bluetooth</i>, pick it from the list.<br>
Keep this window open while you play. You can put it behind the game.</small></p></main></body></html>`;
const ID = how => `Nintendo Switch 2 Pro Controller (${how}, Vendor: 057e Product: 2069)`;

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
  get supported() { return !!(this.nav.usb && this.nav.hid); },
  get btSupported() { return !!this.nav.bluetooth; },
  can(f) { // the page might sit in a frame that isn't allowed USB/HID/Bluetooth
    const d = this._win && !this._win.closed ? this._win.document : document, pp = d.permissionsPolicy || d.featurePolicy;
    try { return !pp || pp.allowsFeature(f); } catch (e) { return true; }
  },
  get allowed() { return this.can('usb') && this.can('hid'); },
  get btAllowed() { return this.can('bluetooth'); },
  // in a portal's frame these APIs exist but are refused: the helper window does the talking instead
  nav: navigator, // the helper window's navigator while it is open
  get live() { return !!this.pad && performance.now() - this._last < 1500; },
  get how() { return !this.live ? '' : this._ble ? 'bt' : 'usb'; },
  _usb: null, _hid: null, _ble: null, _win: null, _last: -1e9, _cal: { l: null, r: null }, _busy: false, _other: 0,

  // a click on "Connect" (USB-C). HID first: that link is the one that reads the buttons AND carries the rumble. It used to
  // ask for USB first, and if the second picker never came (the click had gone stale by then, or another tab held the USB
  // side) the pad was awake, Chrome's own view of it drove the game, and rumble was silently gone. In this order a
  // half-finished connect leaves the pad asleep, so nobody plays on without noticing, and a pad that is already awake
  // needs only this one picker.
  async connect() {
    if (!this.allowed && window.top !== window) return this.helper('usb');
    if (!this.supported) { this.status = 'This browser has no USB access. Use Chrome or Edge.'; return; }
    const stale = () => this.nav.userActivation?.isActive === false; // a picker only opens within a few seconds of a click
    try {
      if (!this._hid) {
        let h = (await this.nav.hid.getDevices()).find(match);
        if (!h) { if (stale()) { this.status = 'Click USB-C again and pick the controller.'; return; } [h] = await this.nav.hid.requestDevice({ filters: [{ vendorId: VID, productId: PID }] }); }
        if (!h) { this.status = 'No controller picked. Plug it in with a USB-C cable and try again.'; return; }
        await this._listen(h);
      }
      this._usb ||= (await this.nav.usb.getDevices()).find(match) || null;
      if (!this._usb) {
        for (let i = 0; i < 8 && !this.live; i++) await sleep(50); // already awake (an earlier visit, Steam)? then its reports are coming in
        if (this.live) { this.status = 'Connected.'; return; }
        if (stale()) { this.status = 'Nearly there. Click USB-C once more and pick the controller again to wake it up.'; return; }
        this._usb = await this.nav.usb.requestDevice({ filters: [{ vendorId: VID, productId: PID }] });
      }
      await this._wake().catch(e => { if (!this.live) throw e; this.status = 'Connected.'; }); // USB side taken by another tab, but it's awake and talking to us
    } catch (e) {
      this.status = /NotFound|No device selected/i.test(e.message || e.name) ? 'No controller picked. Plug it in with a USB-C cable and try again.'
        : /SecurityError|permissions policy|disallowed/i.test(e.message + e.name) ? 'This page blocks USB. Try Bluetooth, or play the downloaded Sloppy Rides.html in Chrome.'
        : /claim|in use/i.test(e.message) ? 'Another tab or app (Steam?) is using the controller. Close it and try again.'
        : 'Could not connect: ' + (e.message || e);
    }
  },

  // no prompts: reconnect to a pad this site was already allowed, on load and whenever it's plugged back in
  async auto() {
    if (this.supported && this.allowed) try {
      const u = (await this.nav.usb.getDevices()).find(match), h = (await this.nav.hid.getDevices()).find(match);
      if (h && !this._hid) await this._listen(h); // first, and whatever happens to the wake-up: it may be awake already
      if (u && !this._usb) { this._usb = u; await this._wake(); }
    } catch (e) { if (this.live) this.status = 'Connected.'; /* otherwise it stays manual */ }
    // a pad paired here before, if Chrome remembers it (getDevices is still behind a flag in some versions): connect when it shows up
    if (this.btSupported && this.btAllowed && this.nav.bluetooth.getDevices && !this._ble) try {
      for (const d of await this.nav.bluetooth.getDevices()) {
        if (this._ble || this._bleWatch?.has(d)) continue;
        (this._bleWatch ||= new Set()).add(d);
        d.addEventListener('advertisementreceived', () => { if (!this._ble && !this._bleBusy) this._bleOpen(d).catch(() => {}); });
        d.watchAdvertisements?.().catch(() => {});
      }
    } catch (e) { /* stays manual */ }
  },

  // ---- Bluetooth ----
  // a click on "Connect" (Bluetooth): Chrome lists nearby Nintendo pads; the player picks theirs
  async connectBle() {
    if (!this.btAllowed && window.top !== window) return this.helper('bt');
    if (!this.btSupported) { this.status = 'This browser has no Bluetooth access. Use Chrome or Edge on a computer.'; return; }
    try {
      const d = await this.nav.bluetooth.requestDevice({ filters: [{ manufacturerData: [{ companyIdentifier: NINTENDO_BT }] }], optionalServices: [BLE.svc, BLE.svc0] });
      await this._bleOpen(d);
    } catch (e) {
      this.status = /NotFound|cancelled|chosen/i.test(e.message + e.name) ? 'No controller picked. Hold the small round button on top of the controller until the lights run, then try again.'
        : /not available|adapter|Bluetooth is/i.test(e.message) ? 'Bluetooth is off, or Chrome is not allowed to use it (Mac: System Settings > Privacy > Bluetooth).'
        : /SecurityError|permissions policy|disallowed/i.test(e.message + e.name) ? 'This page blocks Bluetooth. Play the downloaded Sloppy Rides.html in Chrome instead.'
        : 'Could not connect: ' + (e.message || e);
    }
  },
  async _bleOpen(d) {
    if (this._bleBusy) return; this._bleBusy = true;
    try {
      this.status = 'Connecting by Bluetooth…';
      if (!d._sloppy) { d._sloppy = 1; d.addEventListener('gattserverdisconnected', () => this._bleLost(d)); }
      const server = await d.gatt.connect(), svc = await server.getPrimaryService(BLE.svc);
      const [inp, cmd, resp] = await Promise.all([BLE.input, BLE.cmd, BLE.resp].map(u => svc.getCharacteristic(u)));
      this._rumReset(); this._bleRumble = await svc.getCharacteristic(BLE.rumble).catch(() => null);
      // command replies: one waiter at a time, like the USB side
      let waiter = null;
      resp.addEventListener('characteristicvaluechanged', e => { const v = e.target.value; const w = waiter; waiter = null; w?.(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); });
      await resp.startNotifications().catch(() => {});
      const send = async bytes => {
        const b = new Uint8Array(bytes); b[2] = 0x01; // transport: Bluetooth
        const got = new Promise(r => { waiter = r; });
        await (cmd.writeValueWithoutResponse ? cmd.writeValueWithoutResponse(b) : cmd.writeValue(b));
        return Promise.race([got, sleep(250).then(() => null)]);
      };
      const flash = addr => send([0x02, 0x91, 0x01, 0x01, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, addr & 255, addr >> 8 & 255, addr >> 16 & 255, addr >>> 24]);
      const pad = this._makePad(ID('Bluetooth'));
      inp.addEventListener('characteristicvaluechanged', e => {
        if (this._ble !== d) return;
        const v = e.target.value, D = this.diag; D.ids.bt = (D.ids.bt || 0) + 1; D.n++;
        const b = i => i - 1 < v.byteLength ? v.getUint8(i - 1) : 0; // report 0x09 without its id byte, as WebHID gives it
        D.b3 = b(3); D.b4 = b(4); D.len = v.byteLength;
        this._decode(pad, b); this._last = pad.timestamp = performance.now();
        if (!/Connected/.test(this.status)) this.status = 'Connected by Bluetooth.';
      });
      this._ble = d;
      await inp.startNotifications();
      for (const [k, fac, user] of [['l', 0x13080, 0x1FC040], ['r', 0x130C0, 0x1FC080]]) {
        const f = await flash(fac).catch(() => null); if (f && f.length >= 0x10 + 0x31) this._cal[k] = parseStick(f, 0x10 + 0x28) || this._cal[k];
        const u = await flash(user).catch(() => null); if (u && u.length >= 0x10 + 0x0b && u[0x10] === 0xb2 && u[0x11] === 0xa1) this._cal[k] = parseStick(u, 0x10 + 2) || this._cal[k];
      }
      for (const c of INIT) { await send(c).catch(() => null); if (c[0] === 0x0c) await sleep(120); }
      this.status = performance.now() - this._last < 1000 ? 'Connected by Bluetooth.' : 'Linked by Bluetooth. Press a button.';
    } catch (e) {
      this.status = 'Bluetooth link failed: ' + (e.message || e) + '. Hold the round button on top and try again.';
      if (this._ble === d) this._ble = null;
      try { d.gatt.disconnect(); } catch (x) { /* already gone */ }
      throw e;
    } finally { this._bleBusy = false; }
  },
  _bleLost(d) {
    if (this._ble !== d) return;
    this._ble = null; this._bleRumble = null; if (!this._hid && !this._win) this.pad = null;
    this.status = 'Bluetooth link lost. Reconnecting…';
    // it usually comes back by itself when a button is pressed; try a few times
    let n = 0; const again = () => { if (this._ble || n++ > 5) { if (!this._ble) this.status = 'Bluetooth link lost. Press Connect again.'; return; } this._bleOpen(d).catch(() => setTimeout(again, 2000)); };
    setTimeout(again, 500);
  },

  // ---- helper window, for game frames that may not touch USB/Bluetooth ----
  // A blank window opened from the game is a top-level page on the game's own origin, so USB and HID are allowed in it
  // even when the game's frame isn't. Nothing is loaded into it (so it works from the single itch file, the CrazyGames
  // zip and anywhere else): the game writes a small page into it and calls the devices through ITS navigator. The pad
  // then lives in the game exactly as on a normal page, rumble included. Closing the window drops the controller.
  helper(via) {
    let w = this._win && !this._win.closed ? this._win : window.open('', 'sloppy-pad', 'popup,width=480,height=400');
    if (!w) { this.status = 'The browser blocked the helper window. Allow pop-ups for this site and click again, or play the downloaded Sloppy Rides.html.'; return; }
    let doc; try { doc = w.document; doc.body; } catch (e) { doc = null; }
    if (!doc) { this.status = 'Could not open the helper window here. Play the downloaded Sloppy Rides.html in Chrome instead.'; return; }
    if (!doc.getElementById('sloppyHelper')) { doc.open(); doc.write(HELPER_HTML); doc.close(); }
    this._win = w; this.nav = w.navigator;
    const N = w.navigator; // plugged back in while the window is open
    if (N.usb && !w._sloppyEvents) { w._sloppyEvents = 1;
      N.usb.addEventListener('connect', e => { if (match(e.device)) { this._usb = e.device; this._wake().catch(() => {}); } });
      N.usb.addEventListener('disconnect', e => { if (match(e.device)) this._drop('usb'); });
      N.hid?.addEventListener('connect', e => { if (match(e.device) && !this._hid) this._listen(e.device).catch(() => {}); });
      N.hid?.addEventListener('disconnect', e => { if (match(e.device)) this._drop('hid'); }); }
    const $ = id => doc.getElementById(id), st = $('status');
    const paint = () => { if (w.closed) return; st.textContent = this.status || 'Pick how the controller is connected.'; st.className = this.live || /Connected|Woken|Linked/.test(this.status) ? '' : /fail|Could not|lost|blocked|No controller/i.test(this.status) ? 'warn' : ''; $('bt').style.display = this.nav.bluetooth ? '' : 'none'; };
    $('usb').onclick = () => { this.status = 'Connecting…'; paint(); this.connect().finally(paint); };
    $('bt').onclick = () => { this.status = 'Looking for the controller…'; paint(); this.connectBle().finally(paint); };
    if (via === 'bt') { $('bt').className = ''; $('usb').className = 'alt'; }
    clearInterval(this._winTimer);
    this._winTimer = setInterval(() => {
      if (!w.closed) { paint(); if (this.live && !this._toldBack) { this._toldBack = true; st.textContent = 'Connected. Go back to the game (keep this window open).'; } return; }
      clearInterval(this._winTimer); this._win = null; this.nav = navigator; this._toldBack = false;
      this._usb = null; this._hid = null; this._ble = null; this._bleRumble = null; this.pad = null; this._rumReset();
      this.status = 'The helper window was closed, so the controller let go. Click USB-C or Bluetooth again.';
    }, 400);
    this.status = 'Finish connecting in the small window that just opened (keep it open while you play).';
    this.auto(); // a pad this site was allowed before connects without a click
    w.focus?.(); paint();
  },

  _makePad(id) {
    return this.pad = { id, index: 99, mapping: 'standard', connected: true, timestamp: 0, buttons: Array.from({ length: 17 }, btn), axes: [0, 0, 0, 0], vibrationActuator: null };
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
    this._hid = h; this._rumReset();
    const pad = this._makePad(ID('USB'));
    h.oninputreport = e => { // (a property, not addEventListener: listening to the same pad twice replaces the first)
      // with report ids the id comes separately; without, it's the first byte
      const v = e.data; let o; const D = this.diag; D.ids[e.reportId] = (D.ids[e.reportId] || 0) + 1; D.n++;
      if (e.reportId === REPORT_PRO) o = -1; else if (e.reportId === 0 && v.byteLength && v.getUint8(0) === REPORT_PRO) o = 0; else { this._other = e.reportId; return; }
      const b = i => i + o < v.byteLength ? v.getUint8(i + o) : 0;
      D.b3 = b(3); D.b4 = b(4); D.len = v.byteLength;
      this._decode(pad, b); this._last = pad.timestamp = performance.now();
      if (!/Connected/.test(this.status)) this.status = 'Connected.';
    };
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
    if ((lo || hi) && !r.timer && performance.now() >= r.wait && (this._hid || this._bleRumble)) { r.timer = setInterval(() => this._rumbleSend(), 12); this._rumbleSend(); }
  },
  // busy = when the report now going out was handed over (0 = none); wait = leave it alone until then
  _rum: { lo: 0, hi: 0, seq: 0, timer: 0, busy: 0, fails: 0, wait: 0 },
  _rumReset() { const r = this._rum; clearInterval(r.timer); r.timer = r.busy = r.fails = r.wait = 0; }, // a new link starts clean: the old one's stuck or refused reports don't count against it
  _rumbleSend() {
    const r = this._rum, h = this._hid, bt = !h && this._bleRumble;
    if ((!h && !bt) || !this.live) { clearInterval(r.timer); r.timer = 0; return; } // input stopped coming: don't keep writing to it
    const now = performance.now();
    if (r.fails > 20) { clearInterval(r.timer); r.timer = r.fails = 0; r.wait = now + 1000; return; } // refused over and over: rest a second, then try again (it used to give up until the page was reloaded)
    if (r.busy && now - r.busy < 300) return; // the last one is still going out: skip a beat rather than queue them up (one that never comes back, from a pulled cable, is written off)
    const d = new Uint8Array(63), hf = 0x187, lf = 0x112, ha = r.hi, la = r.lo; // SDL's default frequencies
    d[0] = 0x50 | (r.seq++ & 0x0f);
    d[1] = hf & 0xff; d[2] = (ha >> 4 & 0xfc) | (hf >> 8 & 0x03); d[3] = (ha >> 12 | lf << 4) & 0xff; d[4] = (la & 0xc0) | (lf >> 4 & 0x3f); d[5] = la >> 8 & 0xff;
    d.copyWithin(0x10, 0, 6);
    const last = !ha && !la; if (last) { clearInterval(r.timer); r.timer = 0; }
    r.busy = now; this.diag.sent++;
    (h ? h.sendReport(0x02, d) : bt.writeValueWithoutResponse(d)).then(() => { r.fails = 0; this.rumbleOk = true; this.rumbleErr = ''; }, e => { r.fails++; this.rumbleErr = e.message || String(e); if (r.fails === 3) console.warn('Switch 2 rumble report refused:', this.rumbleErr); }).finally(() => { if (r.busy === now) r.busy = 0; });
  },
  rumbleOk: false, rumbleErr: '',
  diag: { n: 0, ids: {}, b3: 0, b4: 0, len: 0, sent: 0, rewakes: 0 }, // for the test readout: input reports by id, last button bytes, rumble reports sent

  _drop(kind) {
    if (kind === 'usb') this._usb = null;
    if (kind === 'hid') { this._hid = null; this.pad = null; this._rumReset(); }
    if (!this._usb && !this._hid) this.status = 'Unplugged.';
  },
};

if (sw2.btSupported) setTimeout(() => sw2.auto(), 0);
if (sw2.supported) {
  navigator.usb.addEventListener('connect', e => { if (match(e.device)) { sw2._usb = e.device; sw2._wake().catch(() => {}); } });
  navigator.usb.addEventListener('disconnect', e => { if (match(e.device)) sw2._drop('usb'); });
  navigator.hid.addEventListener('connect', e => { if (match(e.device) && !sw2._hid) sw2._listen(e.device).catch(() => {}); });
  navigator.hid.addEventListener('disconnect', e => { if (match(e.device)) sw2._drop('hid'); });
  sw2.auto();
  // a pad that was streaming and went quiet for over half a second (it happened once mid-match with rumble on, and
  // gas and brake died): stop the rumble and send the wake-up sequence again, at most every 3 s
  let lastWake = 0, lastLook = 0;
  setInterval(() => {
    const t = performance.now(), stalled = t - lastLook > 500; lastLook = t;
    if (stalled) return; // the page itself was busy (a level loading): the pad's reports are waiting in line, not missing
    const quiet = t - sw2._last;
    if (!sw2._hid || !sw2._usb || sw2._busy || sw2._last < 0 || quiet < 600 || quiet > 60000 || performance.now() - lastWake < 3000) return;
    lastWake = performance.now(); sw2.diag.rewakes++; sw2.rumble(0, 0); clearInterval(sw2._rum.timer); sw2._rum.timer = 0;
    sw2._wake().catch(() => {});
  }, 250);
}
