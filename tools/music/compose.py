#!/usr/bin/env python3
"""Sloppy Rides match music: original house tracks rendered offline to seamless loops.

Modeled on the feel of Pat's "Housish" (about 129 BPM, four-on-the-floor, pumping offbeat bass,
dense filtered chords, breakdowns that drop the kick), but written in plain, consonant minor-key
progressions so they push the pulse without grinding.

  python3 tools/music/compose.py [track ...]    -> tools/music/out/<id>.wav (then encode, see README)

Needs numpy + scipy. Everything is synthesised here: no samples.
"""
import sys, os, math
import numpy as np
from scipy.signal import lfilter

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
rng = np.random.default_rng(7)


def hz(m): return 440.0 * 2 ** ((m - 69) / 12)


# ---------------------------------------------------------------- filters
def biquad(kind, f, q=0.707, gain_db=0):
    f = min(max(f, 20), SR * 0.45)
    w = 2 * math.pi * f / SR; c, s = math.cos(w), math.sin(w); a = s / (2 * q)
    if kind == 'lp': b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; A = [1 + a, -2 * c, 1 - a]
    elif kind == 'hp': b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; A = [1 + a, -2 * c, 1 - a]
    elif kind == 'bp': b = [a, 0, -a]; A = [1 + a, -2 * c, 1 - a]
    elif kind == 'shelf_lo':
        Ag = 10 ** (gain_db / 40); sq = 2 * math.sqrt(Ag) * a
        b = [Ag * ((Ag + 1) - (Ag - 1) * c + sq), 2 * Ag * ((Ag - 1) - (Ag + 1) * c), Ag * ((Ag + 1) - (Ag - 1) * c - sq)]
        A = [(Ag + 1) + (Ag - 1) * c + sq, -2 * ((Ag - 1) + (Ag + 1) * c), (Ag + 1) + (Ag - 1) * c - sq]
    b = np.array(b) / A[0]; A = np.array(A) / A[0]
    return b, A


def filt(x, kind, f, q=0.707):
    b, a = biquad(kind, f, q)
    return lfilter(b, a, x, axis=-1)


def sweep(x, kind, curve, q=0.707, block=256):
    """Time-varying biquad: curve(t_seconds_array) -> cutoff per block."""
    y = np.zeros_like(x); zi = np.zeros(2) if x.ndim == 1 else np.zeros((x.shape[0], 2))
    n = x.shape[-1]
    for i in range(0, n, block):
        f = float(curve((i + block / 2) / SR))
        b, a = biquad(kind, f, q)
        seg = x[..., i:i + block]
        if x.ndim == 1:
            y[i:i + block], zi = lfilter(b, a, seg, zi=zi)
        else:
            out, zi = lfilter(b, a, seg, axis=-1, zi=zi); y[:, i:i + block] = out
    return y


# ---------------------------------------------------------------- oscillators
def saw(f, n, ph=0.0):
    t = np.arange(n) / SR
    p = (ph + np.cumsum(np.full(n, f) if np.isscalar(f) else f) / SR) % 1.0
    # polyBLEP-ish softening: cheap, plus a gentle lowpass later does the rest
    return 2 * p - 1


def square(f, n, pw=0.5):
    p = (np.cumsum(np.full(n, f) if np.isscalar(f) else f) / SR) % 1.0
    return np.where(p < pw, 1.0, -1.0)


def sine(f, n, ph=0.0):
    return np.sin(2 * math.pi * (np.cumsum(np.full(n, f) if np.isscalar(f) else f) / SR) + ph)


def env_adsr(n, a, d, s, r, hold):
    """hold = seconds before release; returns n samples."""
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    rel = np.clip((t - hold) / max(r, 1e-4), 0, 1)
    e = np.where(t > hold, e * (1 - rel) ** 2, e)
    return e


def supersaw(f, n, voices=5, detune=0.18):
    out = np.zeros(n)
    for v in range(voices):
        d = (v - (voices - 1) / 2) / max(1, (voices - 1) / 2) * detune  # semitones
        out += saw(f * 2 ** (d / 12), n, rng.random())
    return out / voices


# ---------------------------------------------------------------- drums
def kick(punch=1.0, tail=0.32, tone=46):
    n = int(SR * 0.5); t = np.arange(n) / SR
    f = tone + (160 * punch) * np.exp(-t / 0.035)
    body = np.sin(2 * math.pi * np.cumsum(f) / SR) * np.exp(-t / tail)
    click = filt(rng.standard_normal(n) * np.exp(-t / 0.003), 'hp', 1500) * 0.35
    return np.tanh((body + click) * 1.6) * 0.95


def clap():
    n = int(SR * 0.35); t = np.arange(n) / SR; x = np.zeros(n); nz = rng.standard_normal(n)
    for k, d in enumerate([0, 0.011, 0.022]):
        i = int(d * SR); seg = nz[:n - i] * np.exp(-t[:n - i] / 0.008)
        x[i:] += seg * (0.8 if k < 2 else 1)
    x += nz * np.exp(-t / 0.09) * 0.5 * (t > 0.022)
    return filt(filt(x, 'bp', 1300, 0.9), 'hp', 500) * 0.9


def snare_roll_hit():
    n = int(SR * 0.18); t = np.arange(n) / SR
    tone = np.sin(2 * math.pi * 210 * t) * np.exp(-t / 0.03) * 0.5
    nz = filt(rng.standard_normal(n), 'hp', 1800) * np.exp(-t / 0.06)
    return (tone + nz) * 0.6


def hat(open_=False):
    n = int(SR * (0.35 if open_ else 0.08)); t = np.arange(n) / SR
    m = sum(square(f, n) for f in [205.3, 304.4, 369.6, 522.7, 540, 800]) / 6
    x = filt(m * 0.5 + rng.standard_normal(n) * 0.6, 'hp', 7000)
    return x * np.exp(-t / (0.11 if open_ else 0.018)) * (0.45 if open_ else 0.5)


def shaker():
    n = int(SR * 0.06); t = np.arange(n) / SR
    return filt(rng.standard_normal(n), 'bp', 9000, 1.2) * np.exp(-t / 0.014) * (t / 0.004).clip(0, 1) * 0.35


def crash():
    n = int(SR * 2.2); t = np.arange(n) / SR
    m = sum(square(f, n) for f in [311, 457, 593, 829, 1043]) / 5
    return filt(m * 0.3 + rng.standard_normal(n), 'hp', 4500) * np.exp(-t / 0.7) * 0.35


def tom(f0):
    n = int(SR * 0.3); t = np.arange(n) / SR
    f = f0 * (1 + 0.6 * np.exp(-t / 0.02))
    return np.sin(2 * math.pi * np.cumsum(f) / SR) * np.exp(-t / 0.12) * 0.6


# ---------------------------------------------------------------- the mix
class Mix:
    def __init__(self, secs):
        self.n = int(secs * SR)
        self.bus = {k: np.zeros((2, self.n)) for k in ('drums', 'music', 'bass', 'verb', 'delay')}

    def add(self, bus, x, t, pan=0.0, gain=1.0, verb=0.0, delay=0.0):
        i = int(round(t * SR))
        if i >= self.n or i < 0: return
        x = x[: self.n - i] * gain
        l, r = math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4)
        if x.ndim == 1:
            self.bus[bus][0, i:i + len(x)] += x * l * 1.414; self.bus[bus][1, i:i + len(x)] += x * r * 1.414
        else:
            self.bus[bus][:, i:i + x.shape[1]] += x
        if verb: self.add('verb', x if x.ndim == 1 else x.mean(0), t, pan, verb)
        if delay: self.add('delay', x if x.ndim == 1 else x.mean(0), t, pan, delay)


def reverb(x, size=1.0, damp=3500):
    """Plate-ish reverb: convolution with a decaying stereo noise impulse (fast, smooth)."""
    from scipy.signal import fftconvolve
    n = int(SR * 2.2 * size); t = np.arange(n) / SR
    ir = np.zeros((2, n))
    for ch in range(2):
        r = np.random.default_rng(11 + ch).standard_normal(n) * np.exp(-t / (0.45 * size))
        r = sweep(r, 'lp', lambda u: damp * math.exp(-u / 0.9) + 600, 0.7, 1024)   # darker as it decays
        r[: int(0.012 * SR)] = 0                                                    # a little predelay
        ir[ch] = r / np.sqrt((r ** 2).sum())
    pre = filt(x, 'hp', 250)
    return np.stack([fftconvolve(pre[c], ir[c])[: x.shape[1]] for c in range(2)])


def pingpong(x, beat, fb=0.38):
    d = int(beat * 0.75 * SR); out = np.zeros_like(x); src = filt(filt(x.mean(0), 'hp', 400), 'lp', 4500)
    n = len(src)
    for k in range(1, 9):
        o = k * d
        if o >= n: break
        out[k % 2, o:] += src[: n - o] * fb ** (k - 1)
    return out


# ---------------------------------------------------------------- song description
CHORDS = {'m': [0, 3, 7], 'M': [0, 4, 7], 'm7': [0, 3, 7, 10], 'M7': [0, 4, 7, 11], 'sus2': [0, 2, 7], 'sus4': [0, 5, 7], 'add9': [0, 4, 7, 14], 'madd9': [0, 3, 7, 14]}


class Song:
    def __init__(s, **kw):
        s.__dict__.update(kw)


def voice(root, q, center=60):
    """Chord tones near center (close voicing, smooth motion)."""
    notes = []
    for c in CHORDS[q]:
        n = root + c
        while n < center - 6: n += 12
        while n > center + 6: n -= 12
        notes.append(n)
    return sorted(notes)


def render(S):
    beat = 60 / S.bpm; s16 = beat / 4; bar = beat * 4
    bars = sum(n for _, n in S.form)
    loop = bars * bar; tail = 4 * bar
    M = Mix(loop + tail)
    K, CL, HC, HO, SH, CR, SN = kick(S.kickPunch, S.kickTail, S.kickTone), clap(), hat(), hat(True), shaker(), crash(), snare_roll_hit()
    duck = np.ones(M.n)                       # sidechain: everything melodic breathes with the kick
    dk = int(beat * 0.9 * SR); dt = np.arange(dk) / SR
    dshape = 1 - S.pump * np.exp(-dt / (beat * 0.22)) * np.clip(dt / 0.004, 0, 1)
    melody_seed = S.seed
    bi = 0; sections = []
    for name, nb in S.form:
        sections.append((name, bi, nb)); bi += nb
    filt_points = []  # (t, cutoff) for the music bus filter

    for name, b0, nb in sections:
        P = S.parts[name]
        for b in range(b0, b0 + nb):
            tb = b * bar; local = b - b0; last = local == nb - 1
            root, q = S.prog[b % len(S.prog)]
            root += S.key
            # --- drums
            for i in range(16):
                t = tb + i * s16 + (S.swing * s16 if i % 2 else 0)
                vel = 1.0 if i % 4 == 0 else 0.8
                if P.get('kick') and i % 4 == 0 and not (P.get('kickOutLast') and last):
                    M.add('drums', K, t, 0, 1.0); j = int(t * SR); duck[j:j + dk] = np.minimum(duck[j:j + dk], dshape[:max(0, min(dk, M.n - j))])
                if P.get('clap') and i in (4, 12): M.add('drums', CL, t, 0.05, 0.55, verb=0.25)
                if P.get('hat') == 'off' and i % 4 == 2: M.add('drums', HO, t, -0.2, 0.24, verb=0.05)
                if P.get('hat') in ('16', 'off') and i % 4 != 2 and P.get('hat') == '16': M.add('drums', HC, t, 0.3, 0.17 * (1.0 if i % 2 == 0 else 0.6))
                if P.get('hat') == '16' and i % 4 == 2: M.add('drums', HO, t, -0.2, 0.2)
                if P.get('shaker') and i % 2 == 1: M.add('drums', SH, t, 0.45, 0.35 + 0.2 * (i % 4 == 3))
                if P.get('ride') and i % 2 == 0: M.add('drums', HC, t, -0.4, 0.14)
            if P.get('crashFirst') and local == 0: M.add('drums', CR, tb, 0, 0.8, verb=0.2)
            if P.get('roll'):  # snare roll accelerating over the build: 4ths, 8ths, 16ths, 32nds
                frac = local / nb
                step = s16 * (4 if frac < 0.25 else 2 if frac < 0.5 else 1 if frac < 0.875 else 0.5)
                k = 0
                while k * step < bar - 1e-6:
                    t = tb + k * step; g = 0.25 + 0.55 * (local + k * step / bar) / nb
                    M.add('drums', SN, t, 0.1, g, verb=0.3); k += 1
            if P.get('toms') and last:
                for k, f in enumerate([180, 150, 120, 95]): M.add('drums', tom(f), tb + bar / 2 + k * s16 * 2, -0.5 + k * 0.33, 0.6)
            if P.get('riser') and local == 0:
                n = int(nb * bar * SR); t = np.arange(n) / SR; T = nb * bar
                nz = rng.standard_normal(n) * (t / T) ** 2
                r = sweep(nz, 'bp', lambda x: 400 * (12000 / 400) ** min(1, x / T), q=2.5)
                tone = saw(hz(S.key + 48) * 2 ** (2 * t / T), n) * 0.15 * (t / T) ** 2
                M.add('music', r * 0.25 + filt(tone, 'lp', 3000), tb, 0, 1.0, verb=0.35)
            if P.get('impact') and local == 0:
                n = int(SR * 1.5); t = np.arange(n) / SR
                boom = np.sin(2 * math.pi * np.cumsum(55 + 60 * np.exp(-t / 0.08)) / SR) * np.exp(-t / 0.5)
                M.add('drums', np.tanh(boom * 2) * 0.7, tb, 0, 0.8, verb=0.4)

            # --- bass
            bp = P.get('bass')
            if bp:
                pat = S.bassPat[bp]
                for i, ch in enumerate(pat):
                    if ch == '.': continue
                    t = tb + i * s16 + (S.swing * s16 if i % 2 else 0)
                    n_ = root - 24 + (12 if ch == 'o' else 7 if ch == '5' else 0)
                    ln = s16 * (1.7 if bp != 'roll' else 0.9)
                    nn = int((ln + 0.05) * SR); tt = np.arange(nn) / SR
                    f = hz(n_)
                    x = saw(f, nn) * 0.55 + square(f * 0.5, nn) * 0.0 + sine(f, nn) * 0.8
                    cut = S.bassCut * (1 + 3 * np.exp(-tt / 0.06))
                    x = sweep(x, 'lp', lambda u: S.bassCut * (1 + 3 * math.exp(-u / 0.06)), q=1.4, block=128)
                    x *= env_adsr(nn, 0.003, 0.12, 0.6, 0.03, ln)
                    M.add('bass', np.tanh(x * 1.5), t, 0, 0.55)

            # --- chords
            cp = P.get('chords')
            if cp:
                notes = voice(root, q, S.chordCenter)
                if cp == 'pad' and local % 1 == 0:
                    ln = bar; nn = int((ln + 0.6) * SR)
                    x = sum(supersaw(hz(m), nn, 7, 0.22) for m in notes) / len(notes)
                    x = filt(x, 'lp', S.padCut, 0.8) * env_adsr(nn, 0.25, 0.5, 0.85, 0.5, ln)
                    M.add('music', x, tb, -0.15, 0.4, verb=0.4)
                    M.add('music', x, tb + 0.012, 0.15, 0.28)
                else:
                    pat = S.stabPat
                    for i, ch in enumerate(pat):
                        if ch == '.': continue
                        t = tb + i * s16 + (S.swing * s16 if i % 2 else 0)
                        ln = s16 * (1.5 if ch == 'x' else 3)
                        nn = int((ln + 0.3) * SR)
                        x = sum(supersaw(hz(m), nn, 5, 0.12) for m in notes) / len(notes)
                        x = sweep(x, 'lp', lambda u: S.stabCut * (0.6 + 1.2 * math.exp(-u / 0.08)), q=1.1, block=128)
                        x *= env_adsr(nn, 0.004, 0.15, 0.5, 0.1, ln)
                        M.add('music', x, t, -0.1 + 0.2 * (i % 2), 0.62, verb=0.3, delay=0.15)
            # piano-ish house chord (Housish has those bright mid stabs); decaying, consonant
            if P.get('keys'):
                notes = voice(root, q, S.chordCenter + 5)
                for i, ch in enumerate(S.keysPat):
                    if ch == '.': continue
                    t = tb + i * s16 + (S.swing * s16 if i % 2 else 0)
                    nn = int(0.9 * SR); tt = np.arange(nn) / SR
                    x = np.zeros(nn)
                    for m in notes:
                        f = hz(m)
                        for h, a in [(1, 1), (2, 0.45), (3, 0.2), (4, 0.12)]:
                            x += np.sin(2 * math.pi * f * h * tt * (1 + 0.0004 * h)) * a * np.exp(-tt * (2.2 + h * 1.5))
                    x = x / len(notes) * np.clip(tt / 0.002, 0, 1)
                    M.add('music', x, t, 0.2, 0.33, verb=0.35, delay=0.1)

            # --- arp
            ap = P.get('arp')
            if ap:
                notes = voice(root, q, S.arpCenter); seq = S.arpOrder
                for i in range(16):
                    if S.arpRhythm[i] == '.': continue
                    t = tb + i * s16 + (S.swing * s16 if i % 2 else 0)
                    idx = seq[i % len(seq)]
                    m = notes[idx % len(notes)] + 12 * (idx // len(notes))
                    nn = int(s16 * 1.6 * SR); tt = np.arange(nn) / SR
                    x = square(hz(m), nn, 0.3) * 0.5 + saw(hz(m) * 1.003, nn) * 0.5
                    x = sweep(x, 'lp', lambda u: S.arpCut * (0.5 + 2 * math.exp(-u / 0.05)), q=2.0, block=128)
                    x *= np.exp(-tt / 0.09) * np.clip(tt / 0.002, 0, 1)
                    M.add('music', x, t, 0.35 * (1 if i % 2 else -1), 0.2 * (ap if isinstance(ap, float) else 1), verb=0.2, delay=0.35)

            # --- lead: 2-bar motif from chord tones, answered every other phrase
            if P.get('lead'):
                motif = S.leadMotif[(b // 2) % len(S.leadMotif)]
                half = b % 2
                for (pos, deg, ln) in motif:
                    if pos // 16 != half: continue
                    t = tb + (pos % 16) * s16
                    tones = voice(root, q, S.leadCenter)
                    m = tones[deg % len(tones)] + 12 * (deg // len(tones))
                    dur = ln * s16; nn = int((dur + 0.15) * SR); tt = np.arange(nn) / SR
                    vib = 1 + 0.004 * np.sin(2 * math.pi * 5.5 * tt) * np.clip((tt - 0.15) / 0.2, 0, 1)
                    f = hz(m) * vib
                    x = (saw(f * 1.004, nn) + saw(f * 0.996, nn) + 0.5 * square(f * 0.5, nn)) / 2.5
                    x = filt(x, 'lp', S.leadCut, 1.0) * env_adsr(nn, 0.01, 0.2, 0.7, 0.12, dur)
                    M.add('music', x, t, 0.0, 0.26, verb=0.35, delay=0.3)

            fc = P.get('filter')
            if fc: filt_points.append((tb, fc[0] + (fc[1] - fc[0]) * local / nb, tb + bar, fc[0] + (fc[1] - fc[0]) * (local + 1) / nb))
            else: filt_points.append((tb, 20000, tb + bar, 20000))

    # buses
    duckS = np.stack([duck, duck])
    mus = M.bus['music']
    # music-bus filter automation (builds/breaks open up)
    pts = filt_points
    def fcurve(t):
        for a, fa, b, fb in pts:
            if a <= t < b: return fa * (fb / fa) ** ((t - a) / (b - a))
        return 20000
    if any(p[1] < 19000 or p[3] < 19000 for p in pts):
        mus = np.stack([sweep(mus[c], 'lp', fcurve, 0.9, 512) for c in range(2)])
        M.bus['bass'] = np.stack([sweep(M.bus['bass'][c], 'lp', lambda t: max(300, fcurve(t)), 0.8, 512) for c in range(2)])
    mus = mus * duckS
    bass = M.bus['bass'] * (1 - (1 - duckS) * 1.1).clip(0.05, 1)
    verb = reverb(M.bus['verb'] * duckS, 1.0) * 0.55
    dly = pingpong(M.bus['delay'], beat) * 0.6 * duckS
    drums = filt(M.bus['drums'], 'lp', 11000, 0.6)
    mix = drums * 0.9 + mus + bass + verb + dly
    # wrap the tail back onto the start so the loop is seamless
    L = int(loop * SR)
    out = mix[:, :L].copy(); out[:, :mix.shape[1] - L] += mix[:, L:]
    # master: low shelf warmth, glue, soft clip, level to about -14 dB RMS
    out = filt(out, 'hp', 28)
    b, a = biquad('shelf_lo', 110, 0.7, 1.5); out = lfilter(b, a, out, axis=-1)
    rms = np.sqrt((out ** 2).mean()); out *= (10 ** (-17.5 / 20)) / rms
    out = np.tanh(out * 1.15) / np.tanh(1.15)
    out *= min(1.0, 0.97 / max(1e-6, np.abs(out).max()))
    rms = 20 * np.log10(np.sqrt((out ** 2).mean()))
    return out, loop, rms


# ---------------------------------------------------------------- the tracks
# progressions are (semitones above key, quality); key is the tonic in MIDI
P_GROOVE = dict(kick=1, clap=1, hat='16', shaker=1, bass='house', chords='stab')
BASS = {
    'house': '..x...x...x...x.',     # offbeat pump, the Housish move
    'drive': 'x.x.x.x.x.x.x.x.',
    'roll': '.xxx.xxx.xxx.xxx',
    'octave': '..xo..xo..xo..xo',
    'syn': '..x..x.o..x..x.o',
}


def tracks():
    T = {}
    # 1. "Fryer Pressure": straight Housish lineage. C minor, 128, offbeat bass, stabs, keys, then a hook.
    T['fryer-pressure'] = Song(
        title='Fryer Pressure', bpm=128, key=48, swing=0.0, seed=1, pump=0.55,
        kickPunch=1.0, kickTail=0.30, kickTone=46,
        prog=[(0, 'm'), (0, 'm'), (8, 'M'), (8, 'M'), (3, 'M'), (3, 'M'), (10, 'M'), (10, 'M')],  # Cm Ab Eb Bb
        bassPat=BASS, bassCut=700, stabPat='..x...x..x....x.', stabCut=2600, chordCenter=63, padCut=2200,
        keysPat='x..x..x...x..x..', arpCenter=72, arpOrder=[0, 1, 2, 3, 2, 1, 0, 2], arpRhythm='xxxxxxxxxxxxxxxx', arpCut=1800,
        leadCenter=72, leadCut=3200,
        leadMotif=[[(0, 2, 3), (4, 1, 2), (6, 2, 4), (12, 3, 2), (14, 2, 2), (16, 1, 6), (24, 0, 4), (28, 1, 4)],
                   [(0, 2, 3), (4, 1, 2), (6, 2, 4), (12, 4, 3), (16, 3, 8), (26, 2, 2), (28, 1, 4)]],
        form=[('groove', 8), ('groove2', 8), ('build', 8), ('drop', 16), ('break', 8), ('build2', 4), ('drop2', 12)],
        parts={
            'groove': dict(kick=1, clap=1, hat='off', bass='house', chords='stab', filter=(1400, 6000)),
            'groove2': dict(kick=1, clap=1, hat='16', shaker=1, bass='house', chords='stab', keys=1, crashFirst=1),
            'build': dict(kick=1, hat='16', bass='drive', chords='pad', arp=0.7, roll=1, riser=1, filter=(900, 9000), kickOutLast=1),
            'drop': dict(kick=1, clap=1, hat='16', shaker=1, bass='house', chords='stab', keys=1, lead=1, arp=0.6, crashFirst=1, impact=1),
            'break': dict(chords='pad', arp=0.8, keys=1, filter=(700, 3000), crashFirst=1),
            'build2': dict(kick=1, hat='16', bass='drive', chords='pad', roll=1, riser=1, filter=(1200, 12000), kickOutLast=1),
            'drop2': dict(kick=1, clap=1, hat='16', shaker=1, bass='octave', chords='stab', lead=1, arp=0.6, crashFirst=1, impact=1, toms=1),
        })
    # 2. "Grease Fire": faster, A minor, rolling 16th bass and a saw arp up top. Pure adrenaline.
    T['grease-fire'] = Song(
        title='Grease Fire', bpm=134, key=45, swing=0.0, seed=2, pump=0.6,
        kickPunch=1.1, kickTail=0.26, kickTone=48,
        prog=[(0, 'm'), (0, 'm'), (5, 'm'), (5, 'm'), (8, 'M'), (8, 'M'), (7, 'M'), (7, 'M')],  # Am Dm F G
        bassPat=BASS, bassCut=600, stabPat='x..x..x...x..x..', stabCut=3000, chordCenter=64, padCut=2600,
        keysPat='..x...x...x...x.', arpCenter=69, arpOrder=[0, 2, 1, 3, 0, 2, 4, 2], arpRhythm='xxxxxxxxxxxxxxxx', arpCut=2400,
        leadCenter=76, leadCut=3800,
        leadMotif=[[(0, 0, 2), (2, 1, 2), (4, 2, 4), (8, 1, 2), (10, 2, 2), (12, 3, 4), (16, 2, 8), (24, 1, 4), (28, 0, 4)],
                   [(0, 3, 2), (2, 2, 2), (4, 1, 4), (8, 2, 2), (10, 1, 2), (12, 0, 4), (16, 1, 12)]],
        form=[('groove', 8), ('groove2', 8), ('build', 8), ('drop', 16), ('break', 8), ('build2', 8), ('drop2', 16)],
        parts={
            'groove': dict(kick=1, clap=1, hat='16', bass='roll', arp=0.6, filter=(1600, 8000)),
            'groove2': dict(kick=1, clap=1, hat='16', shaker=1, bass='roll', chords='stab', arp=0.7, crashFirst=1),
            'build': dict(kick=1, hat='16', bass='drive', chords='pad', arp=0.8, roll=1, riser=1, filter=(1000, 12000), kickOutLast=1),
            'drop': dict(kick=1, clap=1, hat='16', shaker=1, bass='roll', chords='stab', lead=1, arp=0.5, crashFirst=1, impact=1),
            'break': dict(chords='pad', arp=0.9, filter=(800, 4000), crashFirst=1),
            'build2': dict(kick=1, clap=1, hat='16', bass='drive', chords='pad', arp=0.8, roll=1, riser=1, filter=(1200, 14000), kickOutLast=1),
            'drop2': dict(kick=1, clap=1, hat='16', shaker=1, bass='roll', chords='stab', keys=1, lead=1, arp=0.5, crashFirst=1, impact=1, toms=1),
        })
    # 3. "Drive-Thru Rush": swung, funky house in F minor, bouncy octave bass and piano chords. Groove over hype.
    T['drive-thru-rush'] = Song(
        title='Drive-Thru Rush', bpm=126, key=41, swing=0.12, seed=3, pump=0.5,
        kickPunch=0.9, kickTail=0.34, kickTone=45,
        prog=[(0, 'm7'), (0, 'm7'), (5, 'm7'), (5, 'm7'), (10, 'M'), (10, 'M'), (3, 'M7'), (7, 'sus4')],  # Fm7 Bbm7 Eb Ab C(sus)
        bassPat=BASS, bassCut=800, stabPat='..x..x....x..x..', stabCut=2200, chordCenter=62, padCut=2000,
        keysPat='x..x..x.x..x..x.', arpCenter=72, arpOrder=[0, 1, 2, 1, 3, 2, 1, 2], arpRhythm='x.xx.xx.x.xx.xx.', arpCut=2000,
        leadCenter=74, leadCut=3000,
        leadMotif=[[(0, 2, 2), (3, 2, 1), (4, 3, 3), (8, 2, 2), (10, 1, 4), (16, 0, 3), (19, 1, 3), (22, 2, 6)],
                   [(0, 3, 2), (3, 3, 1), (4, 4, 3), (8, 3, 2), (10, 2, 4), (16, 1, 8), (26, 0, 4)]],
        form=[('groove', 8), ('groove2', 8), ('build', 4), ('drop', 16), ('break', 8), ('build2', 4), ('drop2', 16)],
        parts={
            'groove': dict(kick=1, clap=1, hat='off', shaker=1, bass='octave', keys=1, filter=(2000, 9000)),
            'groove2': dict(kick=1, clap=1, hat='16', shaker=1, bass='octave', keys=1, chords='stab', crashFirst=1),
            'build': dict(kick=1, hat='16', bass='drive', chords='pad', keys=1, roll=1, riser=1, filter=(1200, 12000), kickOutLast=1),
            'drop': dict(kick=1, clap=1, hat='16', shaker=1, bass='syn', keys=1, chords='stab', lead=1, crashFirst=1, impact=1),
            'break': dict(chords='pad', keys=1, arp=0.7, filter=(900, 3500), crashFirst=1),
            'build2': dict(kick=1, hat='16', bass='drive', chords='pad', roll=1, riser=1, filter=(1200, 12000), kickOutLast=1),
            'drop2': dict(kick=1, clap=1, hat='16', shaker=1, bass='octave', keys=1, chords='stab', lead=1, arp=0.5, crashFirst=1, impact=1),
        })
    # 4. "Last Call At The Lot": deeper and darker, G minor, 124. Big pads, pumping, a slow-burn hook. Night levels.
    T['last-call'] = Song(
        title='Last Call At The Lot', bpm=124, key=43, swing=0.06, seed=4, pump=0.65,
        kickPunch=0.95, kickTail=0.38, kickTone=44,
        prog=[(0, 'madd9'), (0, 'madd9'), (8, 'M7'), (8, 'M7'), (3, 'add9'), (3, 'add9'), (10, 'sus2'), (10, 'M')],  # Gm Eb Bb F
        bassPat=BASS, bassCut=550, stabPat='..x.......x..x..', stabCut=2000, chordCenter=62, padCut=1800,
        keysPat='x.....x.....x...', arpCenter=74, arpOrder=[0, 2, 3, 1, 2, 0, 3, 2], arpRhythm='x.xxx.xxx.xxx.x.', arpCut=1600,
        leadCenter=70, leadCut=2600,
        leadMotif=[[(0, 3, 6), (6, 2, 2), (8, 1, 8), (16, 2, 6), (22, 1, 2), (24, 0, 8)],
                   [(0, 3, 6), (6, 4, 2), (8, 5, 8), (16, 4, 4), (20, 3, 4), (24, 2, 8)]],
        form=[('groove', 8), ('groove2', 8), ('build', 8), ('drop', 16), ('break', 8), ('build2', 4), ('drop2', 12)],
        parts={
            'groove': dict(kick=1, hat='off', shaker=1, bass='house', chords='pad', filter=(900, 4000)),
            'groove2': dict(kick=1, clap=1, hat='off', shaker=1, bass='house', chords='pad', arp=0.6, crashFirst=1),
            'build': dict(kick=1, clap=1, hat='16', bass='drive', chords='pad', arp=0.8, roll=1, riser=1, filter=(900, 10000), kickOutLast=1),
            'drop': dict(kick=1, clap=1, hat='16', shaker=1, bass='house', chords='stab', lead=1, arp=0.5, crashFirst=1, impact=1),
            'break': dict(chords='pad', keys=1, arp=0.8, filter=(600, 2500), crashFirst=1),
            'build2': dict(kick=1, hat='16', bass='drive', chords='pad', roll=1, riser=1, filter=(1000, 12000), kickOutLast=1),
            'drop2': dict(kick=1, clap=1, hat='16', shaker=1, bass='octave', chords='stab', lead=1, keys=1, crashFirst=1, impact=1, toms=1),
        })
    # 5. "Overtime": the fastest, D minor, 140. Driving 8th bass, big supersaw stabs, a triumphant major lift.
    T['overtime'] = Song(
        title='Overtime', bpm=140, key=50, swing=0.0, seed=5, pump=0.55,
        kickPunch=1.2, kickTail=0.24, kickTone=50,
        prog=[(0, 'm'), (10, 'M'), (8, 'M'), (10, 'M'), (0, 'm'), (10, 'M'), (5, 'M'), (7, 'M')],  # Dm C Bb C Dm C F G
        bassPat=BASS, bassCut=650, stabPat='x.x..x.x..x..x.x', stabCut=3400, chordCenter=65, padCut=3000,
        keysPat='x...x...x...x...', arpCenter=74, arpOrder=[0, 1, 2, 3, 4, 3, 2, 1], arpRhythm='xxxxxxxxxxxxxxxx', arpCut=2600,
        leadCenter=77, leadCut=4200,
        leadMotif=[[(0, 0, 2), (2, 1, 2), (4, 2, 2), (6, 3, 4), (10, 2, 2), (12, 1, 4), (16, 2, 4), (20, 3, 4), (24, 4, 8)],
                   [(0, 4, 2), (2, 3, 2), (4, 2, 2), (6, 1, 4), (10, 2, 2), (12, 3, 4), (16, 2, 12)]],
        form=[('groove', 8), ('build', 8), ('drop', 16), ('break', 8), ('build2', 8), ('drop2', 16)],
        parts={
            'groove': dict(kick=1, clap=1, hat='16', shaker=1, bass='drive', chords='stab', filter=(1800, 9000)),
            'build': dict(kick=1, hat='16', bass='drive', chords='pad', arp=0.8, roll=1, riser=1, filter=(1200, 14000), kickOutLast=1),
            'drop': dict(kick=1, clap=1, hat='16', shaker=1, bass='drive', chords='stab', lead=1, arp=0.5, crashFirst=1, impact=1),
            'break': dict(chords='pad', arp=0.9, keys=1, filter=(900, 4500), crashFirst=1),
            'build2': dict(kick=1, clap=1, hat='16', bass='roll', chords='pad', arp=0.8, roll=1, riser=1, filter=(1200, 14000), kickOutLast=1),
            'drop2': dict(kick=1, clap=1, hat='16', shaker=1, bass='octave', chords='stab', keys=1, lead=1, arp=0.5, crashFirst=1, impact=1, toms=1),
        })
    return T


if __name__ == '__main__':
    import soundfile as sf
    os.makedirs(OUT, exist_ok=True)
    T = tracks(); want = sys.argv[1:] or list(T)
    for k in want:
        out, loop, rms = render(T[k])
        sf.write(os.path.join(OUT, k + '.wav'), out.T.astype(np.float32), SR, subtype='PCM_16')
        print(f'{k}: {loop:.1f}s loop, {rms:.1f} dB RMS')
