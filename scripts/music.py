#!/usr/bin/env python3
"""Compose et enregistre la bande originale de Cayenne (hors thème titre et prologue, qui sont de
Mothzr) : l'ambiance des terres, le combat de gardien, le choix des épices et la défaite.

Tout est synthétisé ici, sans échantillon : koto (cordes pincées par synthèse modale),
shakuhachi (souffle et vibrato), taiko et percussions, chiptune 16 bits (ondes carrées et
triangle à bande limitée), nappes, cloches FM, chœur à formants, réverbération par convolution.
Les morceaux sont en mi mineur, comme les deux thèmes de Mothzr, et partagent un même motif
(« le motif de Cayenne »). Chacun est une boucle sans couture : les notes et la réverbération
qui débordent de la fin retombent sur le début.

Usage : python3 -I scripts/music.py [nom…] [--debug dossier]
Sortie : src/assets/music/<nom>.ogg (ffmpeg requis)
"""
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "music"
SR = 44100
TAU = 2 * np.pi

# ── Notes ────────────────────────────────────────────────────────────────────

NOTE = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}


def midi(name):
    """« E4 » → 64."""
    pitch, octave = name[:-1], int(name[-1])
    return 12 * (octave + 1) + NOTE[pitch]


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def chord(*names):
    return [midi(n) for n in names]


# Gammes sur mi (intervalles) : éolien (mi mineur naturel), phrygien (le fa qui grince), mineur
# harmonique (le ré# de l'accord de si majeur).
AEOLIAN = (0, 2, 3, 5, 7, 8, 10)
PHRYGIAN = (0, 1, 3, 5, 7, 8, 10)
HARMONIC = (0, 2, 3, 5, 7, 8, 11)


def degree(m, steps, scale=AEOLIAN, tonic=4):
    """La note à `steps` degrés de `m` dans la gamme (sur mi) : une ligne qui reste dans le ton."""
    notes = [o * 12 + (tonic + i) % 12 for o in range(11) for i in scale]
    notes = sorted(set(notes))
    i = max(k for k, v in enumerate(notes) if v <= m)
    return notes[i + steps]


def scale_for(ch):
    """La gamme qui va avec un accord : mineur harmonique s'il porte un ré#, phrygien s'il porte un
    fa, éolien sinon."""
    pcs = {m % 12 for m in ch}
    return HARMONIC if 3 in pcs else PHRYGIAN if 5 in pcs else AEOLIAN


# ── Outils de signal ─────────────────────────────────────────────────────────


def env_adsr(n, a, d, s, r, total=None):
    """Enveloppe ADSR de `n` échantillons (durées en secondes) ; la note est tenue jusqu'à `total`."""
    t = np.arange(n) / SR
    total = n / SR if total is None else total
    e = np.where(t < a, t / max(a, 1e-4), np.where(t < a + d, 1 - (1 - s) * (t - a) / max(d, 1e-4), s))
    rel = np.clip((t - (total - r)) / max(r, 1e-4), 0, 1)
    return e * (1 - rel)


def fade(x, a=0.003, r=0.01):
    """Ni clic au début ni à la fin."""
    n = len(x)
    ia, ir = min(n, int(a * SR)), min(n, int(r * SR))
    if ia:
        x[:ia] *= np.linspace(0, 1, ia)
    if ir:
        x[-ir:] *= np.linspace(1, 0, ir)
    return x


def spectral(x, curve):
    """Filtre fixe par la FFT : `curve(freqs)` donne le gain à chaque fréquence."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) * curve(f), len(x))


def lowpass(x, fc, order=2):
    return spectral(x, lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * order)))


def highpass(x, fc, order=2):
    return spectral(x, lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** (2 * order)))


def bandpass(x, lo, hi):
    return highpass(lowpass(x, hi), lo)


# ── Instruments ──────────────────────────────────────────────────────────────
# Chacun rend un signal mono ; la piste le place dans l'espace (panoramique, réverbération).

RNG = np.random.default_rng(7)


def koto(m, dur, vel=1.0, bright=1.0):
    """Koto : synthèse modale. Les partiels d'une corde un peu raide, pincée près du chevalet,
    qui s'éteignent d'autant plus vite qu'ils sont aigus ; un léger glissé vers la note."""
    f = hz(m)
    ring = min(4.0, max(dur + 0.6, 2.4 * (220 / f) ** 0.35))
    n = int(ring * SR)
    t = np.arange(n) / SR
    k = np.arange(1, 14)[:, None]
    fk = f * k * np.sqrt(1 + 0.00035 * k**2)
    fk = fk[fk[:, 0] < SR * 0.45]
    k = k[: len(fk)]
    amp = (1 / k**1.05) * np.abs(np.sin(np.pi * k * 0.13)) * np.exp(-(k - 1) * 0.12 / bright)
    decay = (1.6 * (220 / f) ** 0.4) / (1 + 0.45 * (k - 1))
    bend = 1 + 0.004 * np.exp(-t / 0.03)  # la corde se tend un instant sous le doigt
    phase = TAU * np.cumsum(np.ones(n) * bend) / SR
    sig = (amp * np.sin(fk * phase + RNG.uniform(0, TAU, (len(k), 1))) * np.exp(-t / decay)).sum(0)
    pluck = lowpass(RNG.standard_normal(n) * np.exp(-t / 0.004), 3500 * bright) * 0.25
    sig = sig + pluck
    # Étouffée au-delà de la durée voulue (le doigt revient sur la corde).
    damp = np.clip(1 - (t - dur) / 0.25, 0.04, 1) if dur < ring else 1
    return fade(sig * damp * vel * 0.5)


def flute(m, dur, vel=1.0, vib=1.0):
    """Shakuhachi : un attaque soufflée qui monte vers la note, un vibrato qui vient tard, du souffle."""
    f = hz(m)
    n = int((dur + 0.18) * SR)
    t = np.arange(n) / SR
    scoop = -55 * np.exp(-t / 0.07)  # cents
    depth = vib * 16 * np.clip((t - 0.35) / 0.4, 0, 1)
    cents = scoop + depth * np.sin(TAU * 5.1 * t + RNG.uniform(0, TAU))
    phase = TAU * np.cumsum(f * 2 ** (cents / 1200)) / SR
    tone = np.sin(phase) + 0.22 * np.sin(2 * phase) + 0.07 * np.sin(3 * phase)
    amp = env_adsr(n, 0.09, 0.2, 0.85, 0.16, dur + 0.18) * (1 + 0.08 * np.sin(TAU * 0.7 * t))
    breath = bandpass(RNG.standard_normal(n), f * 1.5, min(9000, f * 9)) * (0.05 + 0.35 * np.exp(-t / 0.06))
    return fade((tone * amp + breath * amp) * vel * 0.32)


def taiko(vel=1.0, size=1.0):
    """Taiko : la peau frappée descend vite vers sa note, un coup sourd, un peu de bois."""
    f0 = 58 / size
    n = int(1.2 * SR)
    t = np.arange(n) / SR
    f = f0 * (1 + 1.6 * np.exp(-t / 0.022))
    body = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / (0.3 * size))
    over = 0.35 * np.sin(TAU * np.cumsum(f * 1.58) / SR) * np.exp(-t / 0.12)
    skin = lowpass(RNG.standard_normal(n), 1800) * np.exp(-t / 0.035) * 0.5
    return fade((body + over + skin) * vel * 0.4, 0.0008)


def ka(vel=1.0):
    """Le bord du tambour (« ka ») : un claquement de bois."""
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    click = highpass(RNG.standard_normal(n), 1800) * np.exp(-t / 0.012)
    tone = np.sin(TAU * 1150 * t) * np.exp(-t / 0.03) * 0.6
    return fade((click + tone) * vel * 0.22, 0.0005)


def kick(vel=1.0):
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    f = 46 * (1 + 2.4 * np.exp(-t / 0.03))
    return fade(np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.15) * vel * 0.36, 0.0005)


def hat(vel=1.0, open_=False):
    """Charleston à la manière des consoles 16 bits : un bruit court, granuleux."""
    n = int((0.25 if open_ else 0.06) * SR)
    t = np.arange(n) / SR
    step = 3
    noise = np.repeat(RNG.choice([-1.0, 1.0], n // step + 1), step)[:n]
    sig = highpass(noise, 6500) * np.exp(-t / (0.08 if open_ else 0.014))
    return fade(sig * vel * 0.1, 0.0005)


def shaker(vel=1.0):
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    env = np.clip(t / 0.02, 0, 1) * np.exp(-t / 0.03)
    return fade(bandpass(RNG.standard_normal(n), 4000, 9000) * env * vel * 0.12)


def additive(f, n, coef, lp=4000.0, detune_cents=0.0, vib=0.0):
    """Onde à bande limitée : somme d'harmoniques pondérées par `coef(k)`, filtrées en douceur."""
    t = np.arange(n) / SR
    fr = f * 2 ** (detune_cents / 1200)
    kmax = max(1, int(min(SR * 0.45, lp * 3) / fr))
    k = np.arange(1, kmax + 1)[:, None]
    w = coef(k) / np.sqrt(1 + (k * fr / lp) ** 4)
    mod = 1 + (vib * 2 ** (np.sin(TAU * 5.5 * t) * 12 / 1200) - vib) if vib else 1
    phase = TAU * np.cumsum(fr * np.ones(n) * mod) / SR
    return (w * np.sin(k * phase)).sum(0)


def pulse(m, dur, vel=1.0, duty=0.25, lp=3200.0, vib=0.0, rel=0.05, decay=0.0):
    """Onde carrée de console (rapport cyclique `duty`), sans repliement."""
    n = int((dur + rel) * SR)
    sig = additive(hz(m), n, lambda k: np.sin(np.pi * k * duty) / k, lp, vib=vib)
    sus = 0.75 if not decay else 0.35
    e = env_adsr(n, 0.004, decay or 0.08, sus, rel, dur + rel)
    return fade(sig * e * vel * 0.22)


def tri(m, dur, vel=1.0, rel=0.04):
    """Basse triangle, avec une sinusoïde dessous pour le poids."""
    n = int((dur + rel) * SR)
    sig = additive(hz(m), n, lambda k: np.where(k % 2 == 1, (-1.0) ** ((k - 1) // 2) / k**2, 0.0), 2500)
    t = np.arange(n) / SR
    sub = np.sin(TAU * hz(m) * t) * 0.3
    return fade((sig + sub) * env_adsr(n, 0.004, 0.06, 0.85, rel, dur + rel) * vel * 0.2)


def saw_voice(f, n, lp, det):
    return additive(f, n, lambda k: 1 / k, lp, detune_cents=det)


def pad(notes, dur, vel=1.0, lp=1400.0, attack=0.9, release=1.4):
    """Nappe : trois voix désaccordées par note, attaque et relâche lentes ; rend (gauche, droite)."""
    n = int((dur + release) * SR)
    e = env_adsr(n, attack, 0.5, 0.85, release, dur + release)
    L = np.zeros(n)
    R = np.zeros(n)
    for m in notes:
        f = hz(m)
        L += saw_voice(f, n, lp, -7) + 0.6 * saw_voice(f, n, lp, 3)
        R += saw_voice(f, n, lp, 7) + 0.6 * saw_voice(f, n, lp, -3)
    g = vel * 0.11 / max(1, len(notes) ** 0.5)
    return fade(L * e * g, 0.01, 0.05), fade(R * e * g, 0.01, 0.05)


def choir(notes, dur, vel=1.0, attack=0.6, release=1.2):
    """Chœur sans paroles (« ah ») : des harmoniques passées par trois formants."""
    n = int((dur + release) * SR)
    e = env_adsr(n, attack, 0.4, 0.9, release, dur + release)
    form = [(700, 120, 1.0), (1150, 160, 0.5), (2600, 260, 0.25)]

    def coef(k, f):
        fk = k * f
        return sum(a / (1 + ((fk - c) / bw) ** 2) for c, bw, a in form) / k**0.3

    L = np.zeros(n)
    R = np.zeros(n)
    for m in notes:
        f = hz(m)
        for det, side in ((-9, 0), (9, 1), (0, 0), (4, 1)):
            v = additive(f, n, lambda k: coef(k, f), 4500, detune_cents=det, vib=0.002)
            (L if side == 0 else R)[:] += v
    g = vel * 0.1 / max(1, len(notes) ** 0.5)
    return fade(L * e * g, 0.02, 0.05), fade(R * e * g, 0.02, 0.05)


def bell(m, dur=2.5, vel=1.0):
    """Cloche FM : rapport 3,5, indice qui retombe vite."""
    f = hz(m)
    n = int(dur * SR)
    t = np.arange(n) / SR
    idx = 2.6 * np.exp(-t / 0.35)
    sig = np.sin(TAU * f * t + idx * np.sin(TAU * 3.5 * f * t)) * np.exp(-t / (dur * 0.38))
    return fade(sig * vel * 0.16, 0.001)


def stab(notes, vel=1.0):
    """Coup d'orchestre : un accord de cuivres bref, un taiko et un souffle de bruit."""
    dur = 0.32
    n = int((dur + 0.4) * SR)
    t = np.arange(n) / SR
    e = np.exp(-t / 0.16) * np.clip(t / 0.003, 0, 1)
    sig = sum(additive(hz(m), n, lambda k: 1 / k, 3600, detune_cents=d) for m in notes for d in (-6, 6)) * e * 0.05
    noise = lowpass(RNG.standard_normal(n), 3000) * np.exp(-t / 0.05) * 0.2
    return fade((sig + noise) * vel)


def wind(seconds, vel=1.0):
    """Vent : un bruit coloré qui ondule lentement (pour les introductions)."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    sig = bandpass(RNG.standard_normal(n), 300, 1600)
    return fade(sig * (0.5 + 0.5 * np.sin(TAU * t / 7.3)) * vel * 0.05, 0.5, 0.5)


# ── Piste : un tampon circulaire, deux bus (direct et réverbération) ───────────


class Track:
    def __init__(self, bars, bpm, swing=0.0):
        self.bpm = bpm
        self.beat = 60 / bpm
        self.n = int(round(bars * 4 * self.beat * SR))
        self.dry = np.zeros((2, self.n))
        self.wet = np.zeros((2, self.n))
        self.swing = swing

    def at(self, beat):
        """Position (échantillon) d'un temps ; les doubles-croches paires sont légèrement retardées
        si la piste a du swing, et chaque note arrive avec quelques millisecondes d'humanité."""
        b = beat
        if self.swing and abs(b * 4 - round(b * 4)) < 1e-6 and int(round(b * 4)) % 2 == 1:
            b += self.swing * 0.25
        return int(round((b * self.beat + RNG.normal(0, 0.003)) * SR))

    def put(self, sig, beat, pan=0.0, gain=1.0, send=0.25):
        """Pose un signal (mono, ou (gauche, droite)) au temps `beat`, en boucle."""
        if isinstance(sig, tuple):
            L, R = sig
        else:
            a = (pan + 1) * np.pi / 4
            L, R = sig * np.cos(a) * np.sqrt(2), sig * np.sin(a) * np.sqrt(2)
        start = self.at(beat) % self.n
        for ch, s in ((0, L), (1, R)):
            s = s * gain
            idx = (start + np.arange(len(s))) % self.n
            np.add.at(self.dry[ch], idx, s * (1 - send * 0.35))
            np.add.at(self.wet[ch], idx, s * send)

    def mix(self, rt=2.4, predelay=0.02, damp=5500, width=1.0):
        """Réverbération par convolution circulaire (la queue de la fin retombe sur le début)."""
        m = int(rt * 1.6 * SR)
        t = np.arange(m) / SR
        out = self.dry.copy()
        for ch in (0, 1):
            ir = RNG.standard_normal(m) * np.exp(-6.9 * t / rt)
            ir = lowpass(ir, damp, 1) * (t > predelay)
            ir /= np.sqrt((ir**2).sum())
            big = np.zeros(self.n)
            big[: min(m, self.n)] += ir[: min(m, self.n)]
            out[ch] += np.fft.irfft(np.fft.rfft(self.wet[ch]) * np.fft.rfft(big), self.n) * 0.9
        mid = (out[0] + out[1]) / 2
        side = (out[0] - out[1]) / 2 * width
        return np.stack([mid + side, mid - side])


# Spectre moyen des deux thèmes de Mothzr (écran titre et prologue), par tiers d'octave, en dB
# relatifs : la couleur à retrouver.
REF = {31.5: -13.8, 40: -5.5, 50: -4.1, 63: -1.7, 80: -1.4, 100: -3.7, 125: -2.7, 160: -3.5, 200: -5.8, 250: -7.6, 315: -7.2, 400: -7.5, 500: -10.0, 630: -7.7, 800: -6.5, 1000: -8.2, 1250: -15.5, 1600: -18.6, 2000: -20.6, 2500: -23.7, 3150: -24.8, 4000: -28.9, 5000: -30.8, 6300: -30.9, 8000: -31.7, 10000: -33.5, 12500: -36.7, 16000: -41.9}


def ltas(m):
    """Spectre moyen par tiers d'octave (dB relatifs au maximum)."""
    N = 8192
    win = np.hanning(N)
    acc = np.zeros(N // 2 + 1)
    k = 0
    for i in range(0, len(m) - N, N):
        acc += np.abs(np.fft.rfft(m[i : i + N] * win)) ** 2
        k += 1
    f = np.fft.rfftfreq(N, 1 / SR)
    out = np.array([10 * np.log10(acc[(f >= c / 2 ** (1 / 6)) & (f < c * 2 ** (1 / 6))].mean() / max(k, 1) + 1e-20) for c in REF])
    return out - out.max()


def match(x, amount=0.8, limit=10.0):
    """Égalisation automatique vers le profil de référence : la différence, lissée et bornée,
    appliquée en douceur (`amount`) ; le morceau garde son caractère, prend la couleur des thèmes."""
    mine = ltas(x.mean(0))
    diff = np.array(list(REF.values())) - mine
    diff = np.convolve(np.pad(diff, 1, mode="edge"), np.ones(3) / 3, mode="valid")
    gains = np.clip(diff * amount, -limit, limit)
    centers = np.log2(np.array(list(REF)))

    def curve(f):
        lf = np.log2(np.maximum(f, 20))
        return 10 ** (np.interp(lf, centers, gains) / 20)

    return np.stack([spectral(c, curve) for c in x])


def master(x, rms_db=-18.0, ceiling=0.89):
    """Finition : coupe les infra-basses, prend la couleur des thèmes de Mothzr, amène au niveau
    voulu, limite les crêtes en douceur."""
    x = np.stack([highpass(c, 28, 2) for c in x])
    x = match(x)
    rms = np.sqrt((x**2).mean())
    x *= 10 ** (rms_db / 20) / max(rms, 1e-9)
    # Limiteur doux : au-dessus de 70 % du plafond, la crête est arrondie.
    k = ceiling * 0.7
    over = np.abs(x) > k
    x[over] = np.sign(x[over]) * (k + (ceiling - k) * np.tanh((np.abs(x[over]) - k) / (ceiling - k)))
    return x


def save(x, name, debug=None):
    OUT.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(x.T, -1, 1) * 32767).astype("<i2").tobytes()
    wav = OUT / f"{name}.wav"
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm)
    if debug:
        debug.mkdir(parents=True, exist_ok=True)
        (debug / f"{name}.wav").write_bytes(wav.read_bytes())
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), "-c:a", "libvorbis", "-q:a", "5", str(OUT / f"{name}.ogg")], check=True)
    wav.unlink()
    peak = np.abs(x).max()
    rms = 20 * np.log10(np.sqrt((x**2).mean()))
    seam = np.abs(x[:, 0] - x[:, -1]).max()
    print(f"{name} : {x.shape[1] / SR:.1f} s, niveau {rms:.1f} dBFS, crête {peak:.2f}, raccord {seam:.3f}")


# ── Le motif de Cayenne ──────────────────────────────────────────────────────
# Deux mesures en mi mineur pentatonique : une montée, un appui, la réponse qui redescend.
# (temps, durée, note)

MOTIF = [(0, 1, "B4"), (1, 0.5, "D5"), (1.5, 0.5, "E5"), (2, 1.5, "D5"), (3.5, 0.5, "B4"), (4, 1, "A4"), (5, 0.5, "G4"), (5.5, 0.5, "A4"), (6, 2, "B4")]
ANSWER = [(0, 1, "G4"), (1, 0.5, "A4"), (1.5, 0.5, "B4"), (2, 1.5, "A4"), (3.5, 0.5, "G4"), (4, 1, "F#4"), (5, 1, "D4"), (6, 2, "E4")]
# La même réponse sur l'accord de si majeur (ré#) : elle prépare le retour sur mi.
CADENCE = [(0, 1, "F#4"), (1, 0.5, "A4"), (1.5, 0.5, "B4"), (2, 1.5, "A4"), (3.5, 0.5, "F#4"), (4, 1, "D#4"), (5, 1, "F#4"), (6, 2, "B3")]


def shift(phrase, semis):
    return [(b, d, midi(n) + semis) for b, d, n in phrase]


def play(tr, inst, phrase, at, semis=0, vel=1.0, pan=0.0, send=0.3, scale=1.0, **kw):
    for b, d, m in shift(phrase, semis):
        tr.put(inst(m, d * scale * tr.beat, vel * RNG.uniform(0.9, 1.05), **kw), at + b * scale, pan, send=send)


# ── Ambiance : toutes les terres ─────────────────────────────────────────────


def ambiance():
    """Brume et braises — 96 BPM, 64 mesures (2 min 40). Peu de mélodie, une pulsation, des
    couleurs qui changent : nappes, battement de taiko, basse triangle, arpèges de console, koto
    et shakuhachi qui se répondent ; une montée de tension (mode phrygien), une respiration, et la
    boucle repart sur l'introduction."""
    tr = Track(64, 96)
    P1 = [chord("E3", "B3", "F#4", "G4"), chord("C3", "G3", "B3", "E4"), chord("G2", "D3", "B3", "D4"), chord("D3", "A3", "E4", "F#4")]
    P2 = [chord("E3", "B3", "E4", "G4"), chord("F3", "C4", "E4", "A4"), chord("E3", "B3", "D4", "G4"), chord("D3", "A3", "D4", "F#4")]
    P3 = [chord("C3", "G3", "B3", "E4"), chord("A2", "E3", "G3", "B3"), chord("G2", "B2", "E3", "G3"), chord("B2", "E3", "F#3", "A3")]
    plan = [(0, 8, P1, "intro"), (8, 8, P1, "A"), (16, 8, P1, "A2"), (24, 8, P2, "B"), (32, 4, P3, "pause"), (36, 8, P1, "A3"), (44, 8, P2, "B2"), (52, 8, P1, "A4"), (60, 4, P3, "fin")]
    for bar0, length, prog, kind in plan:
        for i in range(length // 2):
            ch = prog[i % 4] if length >= 8 else prog[(i * 2) % 4]
            beat = (bar0 + 2 * i) * 4
            calm = kind in ("intro", "pause", "fin")
            lp = 1800 if calm else 2300 if kind in ("A", "A2", "A3", "A4") else 2800
            tr.put(pad(ch, 8 * tr.beat, 1.0, lp=lp), beat, send=0.5)
            root = ch[0]
            # Battement de cœur : un taiko grave à chaque mesure ; plus serré en tension.
            for b in range(2):
                bb = beat + 4 * b
                tr.put(taiko(0.55 if calm else 0.75), bb, pan=-0.1, send=0.3)
                if not calm:
                    tr.put(taiko(0.35, 1.3), bb + 2.5, pan=0.2, send=0.25)
                    tr.put(kick(0.55), bb)
                    tr.put(kick(0.4), bb + 1.5)
                    tr.put(kick(0.5), bb + 2)
                    if kind in ("B", "B2"):
                        tr.put(taiko(0.4, 1.5), bb + 3.5, pan=-0.3, send=0.25)
                        tr.put(ka(0.6), bb + 3.75, pan=0.4)
                    tr.put(ka(0.45), bb + 3, pan=0.35)
                    # Charleston : croches, puis doubles en tension.
                    if kind not in ("A",):
                        step = 0.25 if kind in ("B", "B2") else 0.5
                        for h in np.arange(0, 4, step):
                            tr.put(hat(0.55 if h % 1 == 0.5 else 0.35), bb + h, pan=0.25, send=0.1)
                # Basse : croches sur la fondamentale, une octave et la quinte pour avancer.
                if not calm:
                    # En degrés de la gamme : octave (7), quinte (4), septième (6), seconde (1).
                    line = [0, 0, 7, 0, 4, 0, 7, 6] if kind not in ("B", "B2") else [0, 0, 7, 0, 1, 0, 7, 0]
                    low = root - 12 if root >= 48 else root
                    for j, st in enumerate(line):
                        tr.put(tri(degree(low, st, scale_for(ch)), 0.42 * tr.beat, 0.8), bb + j * 0.5, send=0.05)
            # Arpèges de console : doubles-croches sur l'accord, discrets.
            if kind not in ("intro", "fin"):
                notes = sorted(set(ch[1:] + [ch[1] + 12]))
                order = [0, 1, 2, 3, 2, 1] if kind != "pause" else [0, 2, 1, 3]
                for s in range(32):
                    m = notes[order[s % len(order)] % len(notes)] + 12
                    tr.put(pulse(m, 0.2 * tr.beat, 0.35 if kind != "pause" else 0.25, duty=0.125, lp=2200), beat + s * 0.25, pan=0.5 if s % 2 else -0.5, send=0.35)
            # Cloches dans les passages calmes.
            if calm:
                for b, m in ((0, ch[-1] + 12), (3, ch[2] + 12), (6.5, ch[-1] + 7)):
                    tr.put(bell(m, 3, 0.6), beat + b, pan=RNG.uniform(-0.6, 0.6), send=0.6)
        tr.put(wind(length * 4 * tr.beat, 0.8 if kind in ("intro", "pause", "fin") else 0.5), bar0 * 4, send=0.2)
    # Le motif : koto d'abord, shakuhachi en réponse ; en tension, une onde carrée le reprend.
    for bar, inst, phrase, semis, vel, pan in [
        (10, koto, MOTIF, 0, 0.9, -0.2), (14, koto, ANSWER, 0, 0.85, -0.2),
        (18, flute, MOTIF, 0, 0.8, 0.15), (22, flute, ANSWER, 0, 0.75, 0.15),
        (26, koto, MOTIF, 0, 0.9, -0.3), (28, flute, shift_names(MOTIF, 12), 0, 0.7, 0.2),
        (33, koto, ANSWER, -12, 0.8, 0), (38, koto, MOTIF, 0, 0.9, -0.2), (40, flute, ANSWER, 12, 0.7, 0.2),
        (46, None, MOTIF, 12, 0.7, 0.1), (50, None, ANSWER, 12, 0.65, 0.1),
        (54, flute, MOTIF, 0, 0.75, 0.2), (56, koto, ANSWER, 0, 0.85, -0.2),
    ]:
        if inst is None:
            play(tr, pulse, phrase, bar * 4, semis, vel, pan, 0.35, duty=0.25, lp=2600, vib=0.003)
        else:
            play(tr, inst, phrase, bar * 4, semis, vel, pan, 0.4 if inst is flute else 0.3)
    # Le koto égrène l'accord pendant la respiration.
    for i, m in enumerate([52, 59, 64, 67, 71, 67, 64, 59] * 2):
        tr.put(koto(m, 0.9, 0.55), 32 * 4 + i * 1.0, pan=-0.3 + 0.08 * (i % 8), send=0.45)
    return master(tr.mix(rt=2.6), -20.0)


def shift_names(phrase, semis):
    """Le motif transposé, toujours sous forme de noms de notes (pour `play`)."""
    names = {v: k for k, v in NOTE.items() if len(k) == 1 or k[1] == "#"}
    out = []
    for b, d, n in phrase:
        m = midi(n) + semis
        out.append((b, d, f"{names[m % 12]}{m // 12 - 1}"))
    return out


# ── Gardien ──────────────────────────────────────────────────────────────────


def gardien():
    """Le gardien — 150 BPM, 64 mesures (1 min 42). Une alarme, puis trois phases comme au
    combat : la pulsation de taiko et la basse en doubles-croches, le motif au premier plan ; le
    chœur et la flûte ; enfin un ton plus haut, coups d'orchestre et arpèges ; une respiration à
    demi-temps, et ça repart."""
    tr = Track(64, 150)
    PROG = [chord("E3", "G3", "B3"), chord("C3", "E3", "G3"), chord("D3", "F#3", "A3"), chord("B2", "D#3", "F#3")]
    plan = [(0, 4, 0, "alarme"), (4, 16, 0, "I"), (20, 16, 0, "II"), (36, 16, 2, "III"), (52, 8, 0, "souffle"), (60, 4, 0, "relance")]
    for bar0, length, up, kind in plan:
        for bar in range(bar0, bar0 + length):
            beat = bar * 4
            ch = [m + up for m in PROG[((bar - bar0) // 2) % 4]]
            root = ch[0]
            if kind == "alarme" or kind == "relance":
                # Roulement qui enfle, et l'alerte : mi, fa, mi.
                for s in range(16):
                    tr.put(taiko(0.25 + 0.5 * (s / 16), 1.4), beat + s * 0.25, pan=-0.3 + 0.6 * (s % 2), send=0.25)
                tr.put(stab(chord("E3", "B3", "E4")), beat, send=0.4)
                tr.put(stab(chord("F3", "C4", "F4"), 0.8), beat + 2.5, send=0.4)
                tr.put(pad([40, 47], 4 * tr.beat, 0.8, lp=900, attack=0.2), beat, send=0.4)
                continue
            if kind == "souffle":
                # Demi-temps : grands coups, chœur, le motif en valeurs longues.
                tr.put(taiko(1.0, 0.8), beat, send=0.4)
                tr.put(taiko(0.6, 1.2), beat + 2, send=0.35)
                tr.put(ka(0.5), beat + 3, pan=0.4)
                if (bar - bar0) % 2 == 0:
                    tr.put(choir([c + 12 for c in ch], 8 * tr.beat, 0.9), beat, send=0.6)
                    tr.put(pad(ch, 8 * tr.beat, 0.7, lp=1200), beat, send=0.4)
                for j in range(8):
                    tr.put(tri(root - 12, 0.9 * tr.beat, 0.7), beat + j * 0.5)
                continue
            # Batterie : grosse caisse et taiko qui poussent, caisse claire en bois sur 2 et 4.
            for b in (0, 1.5, 2, 3.5) if kind != "III" else (0, 0.75, 1.5, 2, 2.75, 3.5):
                tr.put(kick(0.75), beat + b)
            tr.put(taiko(0.9), beat, pan=-0.15, send=0.3)
            tr.put(taiko(0.6, 1.3), beat + 2, pan=0.15, send=0.3)
            for b in (1, 3):
                tr.put(ka(0.8), beat + b, pan=0.3)
                tr.put(hat(0.6, True), beat + b, pan=-0.2, send=0.15)
            if kind in ("II", "III"):
                for h in np.arange(0, 4, 0.25):
                    tr.put(hat(0.5 if h % 0.5 == 0 else 0.3), beat + h, pan=0.3, send=0.08)
            if kind == "III":
                for s in range(0, 16, 2):
                    tr.put(taiko(0.35, 1.6), beat + s * 0.25 + 0.25, pan=-0.4, send=0.2)
                if (bar - bar0) % 2 == 0:
                    tr.put(stab([c + 12 for c in ch], 0.9), beat, send=0.45)
            # Basse en doubles-croches : la fondamentale, une voisine qui grince (fa sur mi, do sur si).
            line = [0, 0, 7, 0, 0, 1, 0, 7, 0, 0, 7, 0, 2, 0, 1, 0]
            base = [m - up for m in ch]
            for s, st in enumerate(line):
                tr.put(tri(degree(base[0] - 12, st, scale_for(base)) + up, 0.2 * tr.beat, 0.85), beat + s * 0.25, send=0.03)
            # Shamisen (koto pincé sec) : un riff en croches.
            riff = [ch[0] + 12, ch[2] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24, ch[2] + 12, ch[1] + 12, ch[0] + 12]
            for j, m in enumerate(riff):
                tr.put(koto(m, 0.35 * tr.beat, 0.6, bright=1.5), beat + j * 0.5, pan=-0.45, send=0.15)
            if kind in ("II", "III") and (bar - bar0) % 4 == 0:
                tr.put(choir([c + 12 for c in ch] + [ch[0] + 24], 16 * tr.beat, 0.8), beat, send=0.55)
            if kind == "III":
                # Arpèges rapides de console, en haut.
                notes = [ch[0] + 24, ch[1] + 24, ch[2] + 24, ch[0] + 36]
                for s in range(16):
                    tr.put(pulse(notes[s % 4], 0.18 * tr.beat, 0.4, duty=0.125, lp=3000), beat + s * 0.25, pan=0.45 if s % 2 else -0.45, send=0.25)
        # Le motif, joué par une onde carrée qui chante, doublé à la tierce en deuxième phase.
        if kind in ("I", "II", "III"):
            for k, phrase in enumerate([MOTIF, ANSWER, MOTIF, CADENCE] * (length // 8)):
                at = (bar0 + k * 2) * 4
                play(tr, pulse, phrase, at, 12 + up, 0.9, 0.1, 0.3, duty=0.25, lp=3000, vib=0.004)
                if kind != "I":
                    play(tr, pulse, phrase, at, 12 + up - 5, 0.5, -0.25, 0.3, duty=0.5, lp=2400)
                if kind == "II" and k % 2 == 1:
                    play(tr, flute, phrase, at, 24, 0.55, 0.35, 0.4)
        if kind == "souffle":
            play(tr, flute, MOTIF, bar0 * 4, 12, 0.8, 0.1, 0.45, scale=2.0)
    return master(tr.mix(rt=1.8, damp=6500), -17.5)


# ── Le choix des épices ──────────────────────────────────────────────────────


def epices():
    """Le choix des épices — 84 BPM, 24 mesures (1 min 09), sol majeur, un peu balancé : koto en
    arpèges, piano de console, petit shaker, la flûte qui chante le motif en majeur."""
    tr = Track(24, 84, swing=0.12)
    PROG = [chord("G2", "B3", "D4", "F#4"), chord("E2", "G3", "B3", "D4"), chord("C3", "E3", "G3", "B3"), chord("D3", "F#3", "A3", "E4")]
    for bar in range(24):
        beat = bar * 4
        ch = PROG[(bar // 2) % 4]
        if bar % 2 == 0:
            tr.put(pad(ch[1:], 8 * tr.beat, 0.7, lp=1100), beat, send=0.5)
        root = ch[0]
        for b, iv, d in ((0, 0, 1.4), (1.5, 7, 0.4), (2, 12, 0.9), (3.5, 7, 0.4)):
            tr.put(tri(root + iv, d * tr.beat, 0.6), beat + b, send=0.05)
        # Koto : arpège montant puis descendant, en croches.
        arp = [ch[1], ch[2], ch[3], ch[2] + 12, ch[3], ch[2], ch[1] + 12, ch[3]]
        for j, m in enumerate(arp):
            tr.put(koto(m, 0.6 * tr.beat, 0.5), beat + j * 0.5, pan=-0.35, send=0.35)
        # Piano de console : accords sur les contretemps.
        for b in (1, 3):
            for m in ch[1:]:
                tr.put(bell(m + 12, 1.2, 0.35), beat + b + 0.5, pan=0.35, send=0.3)
        if bar >= 4:
            for s in range(16):
                tr.put(shaker(0.6 if s % 2 else 0.35), beat + s * 0.25, pan=0.4, send=0.1)
            tr.put(kick(0.35), beat)
            tr.put(kick(0.25), beat + 2.5)
            tr.put(ka(0.3), beat + 2, pan=0.3)
    # Le motif est en mi mineur pentatonique, c'est-à-dire aussi en sol majeur : il s'y pose tel quel.
    for at in (8, 16):
        play(tr, flute, MOTIF, at * 4, 12, 0.65, 0.2, 0.45)
        play(tr, flute, ANSWER, (at + 2) * 4, 12, 0.6, 0.2, 0.45)
    play(tr, koto, MOTIF, 20 * 4, 0, 0.6, -0.2, 0.4)
    return master(tr.mix(rt=2.2, damp=5000), -21.0)


# ── La défaite ───────────────────────────────────────────────────────────────


def defaite():
    """Braises éteintes — 60 BPM, 10 mesures (40 s) : la nappe s'assombrit, le koto rejoue le
    motif lentement, une cloche ; la dernière note tient et rejoint le début."""
    tr = Track(10, 60)
    PROG = [chord("E3", "B3", "G4"), chord("C3", "G3", "E4"), chord("A2", "E3", "C4"), chord("B2", "F#3", "D#4"), chord("E3", "B3", "E4")]
    for i, ch in enumerate(PROG):
        tr.put(pad(ch, 8 * tr.beat, 0.8, lp=900, attack=1.6, release=2.4), i * 8, send=0.55)
        tr.put(tri(ch[0] - 12, 7.5 * tr.beat, 0.45, rel=0.8), i * 8, send=0.2)
    play(tr, koto, MOTIF, 2, 0, 0.7, -0.15, 0.5, scale=1.5)
    play(tr, koto, CADENCE, 18, 0, 0.65, 0.1, 0.5, scale=1.5)
    tr.put(bell(midi("E5"), 4, 0.5), 32, pan=0.3, send=0.7)
    tr.put(bell(midi("B4"), 4, 0.4), 35, pan=-0.3, send=0.7)
    return master(tr.mix(rt=3.4, damp=4200), -23.0)


TRACKS = {"ambiance": ambiance, "gardien": gardien, "epices": epices, "defaite": defaite}


def main():
    args = sys.argv[1:]
    debug = None
    if "--debug" in args:
        i = args.index("--debug")
        debug = Path(args[i + 1])
        del args[i : i + 2]
    for name in args or list(TRACKS):
        global RNG
        RNG = np.random.default_rng(sum(map(ord, name)))
        save(TRACKS[name](), name, debug)


if __name__ == "__main__":
    main()
