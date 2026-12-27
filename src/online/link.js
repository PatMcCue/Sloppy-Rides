// Two browsers talking straight to each other. No game server: the first handshake is a code each player pastes to the other.
// Also where the pretend internet lag is added, so two computers in one house can feel like two ends of the country.

export const STUN = 'stun:stun.l.google.com:19302'; // only for play over the internet: tells a computer its own outside address

// ---------- messages, a shared clock and pretend lag, over any wire ----------
// A wire = { send(data, sure), onmessage, onstate }. `sure` = must arrive, in order; the rest may get lost (a newer one is on its way).
export class Link {
  constructor(wire) {
    this.wire = wire; this.on = {}; this.lag = 0; this.jitter = 0; this.loss = 0; this.up = false;
    this.pings = []; this.offset = 0; this.rtt = 0; this.lastIn = 0; this._sure = 0;
    wire.onmessage = d => this._in(d); wire.onstate = s => { const was = this.up; this.up = s; if (s && !was) this.on.open?.(); if (!s && was) this.on.close?.(); };
    this.timer = setInterval(() => this.up && this.send({ k: 'ping', a: performance.now() }), 200);
  }
  /** Pretend lag: `ms` more there and back (half of it added on each side), wobbling by up to `jitter` ms, dropping a share of the packets. */
  pretend(ms, jitter = 0, loss = 0) { this.lag = ms / 2; this.jitter = jitter; this.loss = loss; this.pings.length = 0; }
  send(data, sure = false) {
    if (!this.up) return; const lost = Math.random() < this.loss; if (lost && !sure) return;
    const now = performance.now(); let wait = this.lag + Math.random() * this.jitter; if (lost) wait += this.lag * 2 + 40; // a lost one that has to arrive is sent again
    if (sure) { wait = Math.max(wait, this._sure - now + .01); this._sure = now + wait; }
    if (wait < 1) this.wire.send(data, sure); else setTimeout(() => this.wire.send(data, sure), wait);
  }
  _in(d) {
    this.lastIn = performance.now();
    if (d instanceof ArrayBuffer) return this.on.state?.(d);
    if (d.k === 'ping') return this.send({ k: 'pong', a: d.a, b: performance.now() });
    if (d.k === 'pong') { // the quickest of the last few round trips says how far apart the two clocks are
      const now = performance.now(), P = this.pings; P.push({ rtt: now - d.a, off: d.b - (d.a + now) / 2 }); if (P.length > 25) P.shift();
      const best = P.reduce((m, p) => p.rtt < m.rtt ? p : m); this.offset = best.off; this.rtt = P.reduce((s, p) => s + p.rtt, 0) / P.length; return;
    }
    this.on[d.k]?.(d);
  }
  /** One of their timestamps on this computer's clock. */
  mine(t) { return t - this.offset; }
}

// ---------- the robot in the frame ----------
export function frameWire(peer) {
  const w = { send: d => peer.postMessage({ sloppy: d }, '*') };
  addEventListener('message', e => { if (e.source === peer && e.data?.sloppy !== undefined) { const d = e.data.sloppy; if (d === 'hi') { if (w.host) peer.postMessage({ sloppy: 'hi' }, '*'); w.onstate?.(true); } else w.onmessage?.(d); } });
  return w;
}

// ---------- WebRTC, by pasted code ----------
// The browser's own description of itself is 1-2 KB. Everything in it that changes fits in a couple of hundred letters.
const b64 = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const TAG = { offer: 'SLOPPY-HOST-', answer: 'SLOPPY-JOIN-' };
function pack(sdp, type, net) {
  const g = r => sdp.match(r)[1], cands = [...sdp.matchAll(/^a=candidate:\S+ 1 udp (\d+) (\S+) (\d+) typ (host|srflx)/gmi)].map(m => [+m[1], m[2], +m[3], m[4] === 'host' ? 0 : 1]);
  const f = g(/^a=fingerprint:sha-256 (\S+)/mi).split(':').map(h => parseInt(h, 16));
  return TAG[type] + b64(new TextEncoder().encode(JSON.stringify([g(/^a=ice-ufrag:(\S+)/m), g(/^a=ice-pwd:(\S+)/m), b64(Uint8Array.from(f)), net ? 1 : 0, ...cands]))) + '-END';
}
function unpack(text, type) {
  const m = text.replace(/\s+/g, '').match(new RegExp(TAG[type] + '([A-Za-z0-9_-]+?)-END')); if (!m) return null;
  let u, p, f, net, cands; try { [u, p, f, net, ...cands] = JSON.parse(new TextDecoder().decode(un64(m[1]))); f = [...un64(f)].map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(':'); } catch (e) { return null; }
  // written by another computer: only what a browser would write gets through
  const ok = v => typeof v === 'string' && /^[A-Za-z0-9+/]{4,256}$/.test(v); if (!ok(u) || !ok(p) || f.length !== 95) return null;
  const list = cands.filter(c => Array.isArray(c) && Number.isInteger(c[0]) && typeof c[1] === 'string' && /^[A-Za-z0-9.:-]{3,80}$/.test(c[1]) && Number.isInteger(c[2])).slice(0, 20)
    .map(([pr, ip, port, kind], i) => `candidate:${i + 1} 1 udp ${pr} ${ip} ${port} typ ${kind ? 'srflx raddr 0.0.0.0 rport 0' : 'host'}`);
  const sdp = ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', `a=ice-ufrag:${u}`, `a=ice-pwd:${p}`, `a=fingerprint:sha-256 ${f}`,
    `a=setup:${type === 'offer' ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', ...list.map(c => 'a=' + c), ''].join('\r\n');
  return { desc: { type, sdp }, net: !!net, list };
}
const gathered = pc => new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && r()); setTimeout(r, 4000); });

/** One end of a direct connection. `net` = over the internet (asks STUN for the outside address), else the same Wi-Fi only. */
export class RtcWire {
  constructor(net) {
    this.net = net; const pc = this.pc = new RTCPeerConnection(net ? { iceServers: [{ urls: STUN }] } : {});
    this.fast = pc.createDataChannel('state', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }); this.fast.binaryType = 'arraybuffer';
    this.sure = pc.createDataChannel('events', { negotiated: true, id: 1 });
    const state = () => this.onstate?.(this.fast.readyState === 'open' && this.sure.readyState === 'open');
    this.fast.onmessage = e => e.data instanceof ArrayBuffer ? this.onmessage?.(e.data) : this._json(e.data); this.sure.onmessage = e => this._json(e.data);
    for (const c of [this.fast, this.sure]) { c.onopen = c.onclose = state; }
    pc.onconnectionstatechange = () => this.onphase?.(pc.connectionState);
  }
  _json(s) { let d; try { d = JSON.parse(s); } catch (e) { return; } if (d && typeof d === 'object') this.onmessage?.(d); }
  send(d, sure) { const c = sure ? this.sure : this.fast; if (c.readyState === 'open') c.send(d instanceof ArrayBuffer ? d : JSON.stringify(d)); }
  async host() { await this.pc.setLocalDescription(await this.pc.createOffer()); await gathered(this.pc); return pack(this.pc.localDescription.sdp, 'offer', this.net); }
  async accept(text) { const a = unpack(text, 'answer'); if (!a) return false; await this.pc.setRemoteDescription(a.desc); return true; }
  static async join(text) {
    const o = unpack(text, 'offer'); if (!o) return null; const w = new RtcWire(o.net); await w.pc.setRemoteDescription(o.desc);
    await w.pc.setLocalDescription(await w.pc.createAnswer()); await gathered(w.pc); w.code = pack(w.pc.localDescription.sdp, 'answer', o.net);
    // the host can take a minute to paste the reply; keep knocking meanwhile, or this side gives up before they do
    w.knock = setInterval(() => { if (w.pc.connectionState === 'connected' || w.pc.signalingState === 'closed') return clearInterval(w.knock); for (const c of o.list) w.pc.addIceCandidate({ candidate: c, sdpMid: '0' }).catch(() => {}); }, 3000);
    return w;
  }
}
