#!/usr/bin/env python3
"""Compose et enregistre la bande originale de Cayenne (hors thème titre et prologue, qui sont de
Mothzr) : l'ambiance des terres, le combat de gardien, le choix des épices et la défaite.

Tout est synthétisé ici, sans échantillon : koto (cordes pincées par synthèse modale),
shakuhachi (souffle et vibrato), taiko et percussions, chiptune 16 bits (ondes carrées et
triangle à bande limitée), nappes, cloches FM, chœur à formants, réverbération par convolution.
Les morceaux sont en mi mineur, comme les deux thèmes de Mothzr, et partagent un même motif
(« le motif de Cayenne »). Chacun est une boucle sans couture : les notes et la réverbération
qui débordent de la fin retombent sur le début.

L'ambiance et le gardien sont rendus en couches : une piste de base et des couches de même
longueur exacte, écrites sur le même tampon circulaire et les mêmes mesures, que le jeu superpose
selon l'intensité du combat (ambiance) ou la phase du gardien (src/core/audio.ts).

Usage : python3 -I scripts/music.py [nom…] [--debug dossier]
Sortie : src/assets/music/<nom>.ogg, et <nom>-<couche>.ogg pour les couches (ffmpeg requis)
"""
import subprocess
import sys
import wave
from contextlib import contextmanager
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
# Mi mineur pentatonique (mi, sol, la, si, ré) : celle du motif, sur laquelle brodent les fills.
PENTA = (0, 3, 5, 7, 10)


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


def brass(notes, dur, vel=1.0, attack=0.05):
    """Cuivres : des dents de scie désaccordées dont le timbre s'ouvre à l'attaque (le souffle qui
    force l'embouchure) puis se referme un peu, un vibrato léger ; rend (gauche, droite)."""
    n = int((dur + 0.22) * SR)
    t = np.arange(n) / SR
    e = env_adsr(n, attack, 0.2, 0.72, 0.2, dur + 0.22)
    # Ouverture du timbre : de sombre à brillant en deux attaques, puis retour à mi-chemin.
    b = np.clip(t / (attack * 2.5), 0, 1) * (0.45 + 0.55 * np.exp(-t / 0.35))
    L = np.zeros(n)
    R = np.zeros(n)
    for m in notes:
        f = hz(m)
        for det, side in ((-8, L), (8, R), (0, None)):
            dark = additive(f, n, lambda k: 1 / k, 700, detune_cents=det, vib=0.002)
            bright = additive(f, n, lambda k: 1 / k, 3400, detune_cents=det, vib=0.002)
            v = dark + (bright - dark) * b
            if side is None:
                L += v * 0.6
                R += v * 0.6
            else:
                side += v
    g = vel * 0.075 / max(1, len(notes) ** 0.5)
    return fade(L * e * g, 0.002, 0.04), fade(R * e * g, 0.002, 0.04)


def riser(seconds, vel=1.0):
    """Montée de souffle : un bruit dont la couleur monte vers l'aigu et qui enfle jusqu'au temps
    fort, où il s'arrête net (la section suivante prend le relais)."""
    n = int(seconds * SR)
    x = np.arange(n) / n
    noise = RNG.standard_normal(n)
    bands = [(250, 600), (500, 1200), (1000, 2400), (2000, 4800), (4000, 9500)]
    sig = np.zeros(n)
    for i, (lo, hi) in enumerate(bands):
        c = 0.25 + 0.75 * i / (len(bands) - 1)  # moment où la bande culmine
        # Bruit rose plutôt que blanc : chaque bande pèse autant à l'oreille, l'aigu ne siffle pas.
        sig += bandpass(noise, lo, hi) / np.sqrt((hi - lo) / 350) * np.exp(-(((x - c) / 0.3) ** 2))
    return fade(sig * x**2 * vel * 0.1, 0.05, 0.006)


# ── Piste : un tampon circulaire, deux bus (direct et réverbération) ───────────


class Track:
    """Un tampon circulaire de `bars` mesures. Une piste peut avoir plusieurs couches (`layers`) :
    elles partagent la longueur, le tempo et la salle, et chacune a ses deux bus ; `with
    tr.layer(nom):` choisit celle où vont les notes posées."""

    def __init__(self, bars, bpm, swing=0.0, layers=("base",)):
        self.bpm = bpm
        self.beat = 60 / bpm
        self.n = int(round(bars * 4 * self.beat * SR))
        self.layers = tuple(layers)
        self.bus = {k: (np.zeros((2, self.n)), np.zeros((2, self.n))) for k in self.layers}
        self.cur = self.layers[0]
        self.swing = swing

    @contextmanager
    def layer(self, name):
        """Ce qui est posé dans le bloc va dans la couche `name`."""
        prev, self.cur = self.cur, name
        try:
            yield
        finally:
            self.cur = prev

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
        dry, wet = self.bus[self.cur]
        for ch, s in ((0, L), (1, R)):
            s = s * gain
            idx = (start + np.arange(len(s))) % self.n
            np.add.at(dry[ch], idx, s * (1 - send * 0.35))
            np.add.at(wet[ch], idx, s * send)

    def mix(self, rt=2.4, predelay=0.02, damp=5500, width=1.0):
        """Réverbération par convolution circulaire (la queue de la fin retombe sur le début).
        Toutes les couches passent par la même salle : leur somme sonne comme si tout avait été
        joué ensemble. Rend la piste (2, n), ou {couche: piste} si elle a plusieurs couches."""
        m = int(rt * 1.6 * SR)
        t = np.arange(m) / SR
        rooms = []
        for ch in (0, 1):
            ir = RNG.standard_normal(m) * np.exp(-6.9 * t / rt)
            ir = lowpass(ir, damp, 1) * (t > predelay)
            ir /= np.sqrt((ir**2).sum())
            big = np.zeros(self.n)
            big[: min(m, self.n)] += ir[: min(m, self.n)]
            rooms.append(np.fft.rfft(big))
        res = {}
        for name, (dry, wet) in self.bus.items():
            out = dry.copy()
            for ch in (0, 1):
                out[ch] += np.fft.irfft(np.fft.rfft(wet[ch]) * rooms[ch], self.n) * 0.9
            mid = (out[0] + out[1]) / 2
            side = (out[0] - out[1]) / 2 * width
            res[name] = np.stack([mid + side, mid - side])
        return res if len(res) > 1 else res[self.layers[0]]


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


def match_curve(x, amount=0.8, limit=10.0):
    """Égalisation automatique vers le profil de référence : la différence, lissée et bornée,
    appliquée en douceur (`amount`) ; le morceau garde son caractère, prend la couleur des thèmes.
    Rend la courbe de gain (pour `spectral`)."""
    mine = ltas(x.mean(0))
    diff = np.array(list(REF.values())) - mine
    diff = np.convolve(np.pad(diff, 1, mode="edge"), np.ones(3) / 3, mode="valid")
    gains = np.clip(diff * amount, -limit, limit)
    centers = np.log2(np.array(list(REF)))

    def curve(f):
        lf = np.log2(np.maximum(f, 20))
        return 10 ** (np.interp(lf, centers, gains) / 20)

    return curve


def match(x, amount=0.8, limit=10.0):
    curve = match_curve(x, amount, limit)
    return np.stack([spectral(c, curve) for c in x])


def soft_limit(x, ceiling=0.89):
    """Limiteur doux : au-dessus de 70 % du plafond, la crête est arrondie."""
    k = ceiling * 0.7
    over = np.abs(x) > k
    x[over] = np.sign(x[over]) * (k + (ceiling - k) * np.tanh((np.abs(x[over]) - k) / (ceiling - k)))
    return x


def master(x, rms_db=-18.0, ceiling=0.89):
    """Finition : coupe les infra-basses, prend la couleur des thèmes de Mothzr, amène au niveau
    voulu, limite les crêtes en douceur."""
    x = np.stack([highpass(c, 28, 2) for c in x])
    x = match(x)
    rms = np.sqrt((x**2).mean())
    x *= 10 ** (rms_db / 20) / max(rms, 1e-9)
    return soft_limit(x, ceiling)


def master_layers(stems, rms_db, level, color, trims=None, ceiling=0.89):
    """Finition d'une piste en couches. Toutes reçoivent le même traitement linéaire (coupe des
    infra-basses, couleur des thèmes de Mothzr mesurée sur le mélange `color`, gain qui amène le
    mélange `level` à `rms_db`) : leur somme reste celle d'un seul morceau. Seul le limiteur doux
    agit couche par couche, pour qu'aucune ne sature seule. `level`, `color` : poids de chaque
    couche dans le mélange de référence ; `trims` : dosage fixe d'une couche avant tout."""
    trims = trims or {}
    x = {k: np.stack([highpass(c, 28, 2) for c in v]) * trims.get(k, 1.0) for k, v in stems.items()}

    def blend(w):
        return sum(x[k] * w.get(k, 0.0) for k in x)

    curve = match_curve(blend(color))
    x = {k: np.stack([spectral(c, curve) for c in v]) for k, v in x.items()}
    ref = blend(level)
    g = 10 ** (rms_db / 20) / max(np.sqrt((ref**2).mean()), 1e-9)
    return {k: soft_limit(v * g, ceiling) for k, v in x.items()}


def stats(x):
    """Niveau (dBFS), crête et raccord de boucle (écart entre le dernier et le premier échantillon,
    comparé au pas le plus grand d'un échantillon à l'autre dans le morceau)."""
    rms = 20 * np.log10(np.sqrt((x**2).mean()) + 1e-12)
    seam = np.abs(x[:, 0] - x[:, -1]).max()
    return f"niveau {rms:.1f} dBFS, crête {np.abs(x).max():.2f}, raccord {seam:.3f} (pas max {np.abs(np.diff(x, axis=1)).max():.3f})"


def save(x, name, debug=None, quality=5):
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
    ogg = OUT / f"{name}.ogg"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), "-c:a", "libvorbis", "-q:a", str(quality), str(ogg)], check=True)
    wav.unlink()
    print(f"{name} : {x.shape[1] / SR:.1f} s ({x.shape[1]} échantillons), {stats(x)}, {ogg.stat().st_size / 1e6:.2f} Mo")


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

# Les fills de la couche combat : un koto nerveux (ou le shakuhachi) qui répond au motif dans ses
# silences. (temps, durée, degré de la gamme pentatonique compté depuis l'appui, vélocité)
RUN = [(0, 0.25, 0, 1.0), (0.25, 0.25, -1, 0.7), (0.5, 0.25, -2, 0.8), (0.75, 0.25, -3, 0.7), (1, 0.5, -2, 0.9), (1.5, 0.25, -2, 0.6), (1.75, 0.25, -1, 0.7), (2, 0.75, 0, 1.0), (2.75, 0.25, 1, 0.7), (3, 0.5, 0, 0.9), (3.5, 0.5, -1, 0.7),
       (4, 0.25, 0, 0.8), (4.25, 0.25, 0, 0.5), (4.5, 0.25, 0, 0.65), (4.75, 0.25, 0, 0.5), (5, 0.5, 1, 0.9), (5.5, 0.5, 0, 0.7), (6, 0.5, -1, 0.8), (6.5, 1, -3, 0.9)]
CLIMB = [(0, 0.5, -2, 0.9), (0.5, 0.25, -1, 0.6), (0.75, 0.25, 0, 0.7), (1, 0.25, 1, 0.9), (1.25, 0.25, 0, 0.6), (1.5, 0.5, 1, 0.8), (2, 0.25, 2, 1.0), (2.25, 0.25, 1, 0.6), (2.5, 0.25, 0, 0.7), (2.75, 0.25, -1, 0.6), (3, 1, 0, 0.9),
         (4.5, 0.25, -1, 0.6), (4.75, 0.25, 0, 0.7), (5, 0.5, 1, 0.9), (5.5, 0.5, -1, 0.7), (6, 1.5, 0, 0.9)]
CALL = [(0, 1.5, 0, 1.0), (1.5, 0.5, -1, 0.7), (2, 0.5, 0, 0.8), (2.5, 1.5, 1, 0.9), (4.5, 0.5, 0, 0.7), (5, 1, -1, 0.8), (6, 1.5, -2, 0.85)]


def anchor(ch, near=76):
    """L'appui d'un fill : la note de l'accord, dans la gamme pentatonique, la plus proche de
    `near` (mi 5)."""
    pcs = {m % 12 for m in ch} & {(4 + i) % 12 for i in PENTA}
    return min((m for m in range(near - 7, near + 8) if m % 12 in pcs), key=lambda m: (abs(m - near), m))


def fill(tr, figure, ch, at, inst, vel, pan, send, legato=1.0, **kw):
    a = anchor(ch)
    for b, d, st, v in figure:
        tr.put(inst(degree(a, st, PENTA), d * legato * tr.beat, vel * v * RNG.uniform(0.9, 1.05), **kw), at + b, pan, send=send)


def ambiance():
    """Brume et braises — 96 BPM, 64 mesures (2 min 40), en trois couches calées sur le même
    tampon. La couche calme (ambiance.ogg) se suffit : nappes, battement de taiko, basse tenue,
    arpèges de console discrets, cloches, le koto et le shakuhachi qui se répondent sur le motif.
    La couche combat apporte la pulsation : taiko, ka, grosse caisse, charleston, basse en croches,
    et un koto nerveux (ou le shakuhachi) qui répond au motif dans ses silences. La couche tension,
    pour les moments très chargés : charleston en doubles-croches, roulements de taiko, coups
    d'orchestre, l'onde carrée qui double le motif à l'octave, montées de souffle avant les
    sections. Le plan : introduction ; la pulsation s'installe ; une montée en mode phrygien ; une
    respiration ; retour ; seconde tension ; la fin rejoint l'introduction."""
    tr = Track(64, 96, layers=("calme", "combat", "tension"))
    P1 = [chord("E3", "B3", "F#4", "G4"), chord("C3", "G3", "B3", "E4"), chord("G2", "D3", "B3", "D4"), chord("D3", "A3", "E4", "F#4")]
    P2 = [chord("E3", "B3", "E4", "G4"), chord("F3", "C4", "E4", "A4"), chord("E3", "B3", "D4", "G4"), chord("D3", "A3", "D4", "F#4")]
    P3 = [chord("C3", "G3", "B3", "E4"), chord("A2", "E3", "G3", "B3"), chord("G2", "B2", "E3", "G3"), chord("B2", "E3", "F#3", "A3")]
    plan = [(0, 8, P1, "intro"), (8, 8, P1, "A"), (16, 8, P1, "A2"), (24, 8, P2, "B"), (32, 4, P3, "pause"), (36, 8, P1, "A3"), (44, 8, P2, "B2"), (52, 8, P1, "A4"), (60, 4, P3, "fin")]
    chords = {}
    for bar0, length, prog, kind in plan:
        calm = kind in ("intro", "pause", "fin")
        tense = kind in ("B", "B2")
        for i in range(length // 2):
            ch = prog[i % 4] if length >= 8 else prog[(i * 2) % 4]
            beat = (bar0 + 2 * i) * 4
            chords[bar0 + 2 * i] = ch
            low = ch[0] - 12 if ch[0] >= 48 else ch[0]
            sc = scale_for(ch)
            with tr.layer("calme"):
                lp = 1800 if calm else 2800 if tense else 2300
                tr.put(pad(ch, 8 * tr.beat, 1.0, lp=lp), beat, send=0.5)
                # Battement de cœur : un taiko grave à chaque mesure.
                for b in range(2):
                    tr.put(taiko(0.55 if calm else 0.6), beat + 4 * b, pan=-0.1, send=0.3)
                # Une basse tenue sous la nappe, quand la pulsation est là.
                if not calm:
                    tr.put(tri(low, 7.4 * tr.beat, 0.45, rel=0.4), beat, send=0.1)
                # Arpèges de console : doubles-croches sur l'accord, discrets.
                if kind not in ("intro", "fin"):
                    notes = sorted(set(ch[1:] + [ch[1] + 12]))
                    order = [0, 1, 2, 3, 2, 1] if kind != "pause" else [0, 2, 1, 3]
                    for s in range(32):
                        m = notes[order[s % len(order)] % len(notes)] + 12
                        tr.put(pulse(m, 0.2 * tr.beat, 0.3 if kind != "pause" else 0.25, duty=0.125, lp=2200), beat + s * 0.25, pan=0.5 if s % 2 else -0.5, send=0.35)
                # Des cloches dans les passages calmes.
                if calm:
                    for b, m in ((0, ch[-1] + 12), (3, ch[2] + 12), (6.5, ch[-1] + 7)):
                        tr.put(bell(m, 3, 0.6), beat + b, pan=RNG.uniform(-0.6, 0.6), send=0.6)
            with tr.layer("combat"):
                for b in range(2):
                    bb = beat + 4 * b
                    if kind == "pause":
                        # La respiration : des tambours qui parlent bas, la basse en noires.
                        tr.put(kick(0.4), bb)
                        tr.put(taiko(0.42, 1.2), bb + 1.5, pan=0.2, send=0.3)
                        tr.put(taiko(0.32, 1.4), bb + 2, pan=-0.2, send=0.3)
                        tr.put(ka(0.35), bb + 3, pan=0.35)
                        tr.put(ka(0.22), bb + 3.5, pan=0.35)
                        line = [(0, 0, 1.4), (2, 0, 0.9), (3, 4, 0.9)]
                    elif calm:
                        # Introduction et fin : à demi-temps.
                        tr.put(kick(0.5), bb)
                        tr.put(kick(0.35), bb + 2)
                        tr.put(taiko(0.45, 1.3), bb + 2.5, pan=0.2, send=0.25)
                        tr.put(ka(0.4), bb + 3, pan=0.35)
                        for h in (0.5, 1.5, 2.5, 3.5):
                            tr.put(hat(0.4), bb + h, pan=0.25, send=0.1)
                        line = [(0, 0, 0.9), (1.5, 7, 0.4), (2, 0, 0.9), (3, 4, 0.4), (3.5, 0, 0.4)]
                    else:
                        tr.put(taiko(0.7), bb, pan=-0.1, send=0.3)
                        tr.put(taiko(0.38, 1.3), bb + 2.5, pan=0.2, send=0.25)
                        tr.put(kick(0.55), bb)
                        tr.put(kick(0.4), bb + 1.5)
                        tr.put(kick(0.5), bb + 2)
                        tr.put(ka(0.45), bb + 3, pan=0.35)
                        if tense:
                            tr.put(taiko(0.4, 1.5), bb + 3.5, pan=-0.3, send=0.25)
                            tr.put(ka(0.6), bb + 3.75, pan=0.4)
                        # Charleston : croches, doubles en tension.
                        for h in np.arange(0, 4, 0.25 if tense else 0.5):
                            tr.put(hat(0.55 if h % 1 == 0.5 else 0.35), bb + h, pan=0.25, send=0.1)
                        # Basse en croches, en degrés de la gamme : octave (7), quinte (4),
                        # septième (6), seconde (1).
                        degs = [0, 0, 7, 0, 1, 0, 7, 0] if tense else [0, 0, 7, 0, 4, 0, 7, 6]
                        line = [(j * 0.5, st, 0.42) for j, st in enumerate(degs)]
                    for off, st, d in line:
                        tr.put(tri(degree(low, st, sc), d * tr.beat, 0.8), bb + off, send=0.05)
            with tr.layer("tension"):
                for b in range(2):
                    bb = beat + 4 * b
                    if kind == "pause":
                        # Sous la respiration, un tambour sourd en croches.
                        for h in np.arange(0, 4, 0.5):
                            tr.put(taiko(0.22 if h % 1 else 0.3, 1.2), bb + h, pan=-0.25, send=0.25)
                        continue
                    # Charleston en doubles-croches, ouvert sur le dernier contretemps.
                    for h in np.arange(0, 4, 0.25):
                        acc = 0.24 if h % 1 == 0.5 else 0.16 if h % 1 == 0 else 0.12
                        tr.put(hat(acc * (0.75 if calm else 1.0)), bb + h, pan=-0.3, send=0.08)
                    tr.put(hat(0.3, True), bb + 3.5, pan=-0.3, send=0.15)
                    tr.put(kick(0.38), bb + 3.75)
                    if tense:
                        tr.put(kick(0.3), bb + 0.75)
                # Un roulement de taiko referme les deux mesures (« doko-doko »).
                for j, (off, size) in enumerate(((7, 1.5), (7.25, 1.6), (7.5, 1.4), (7.75, 1.5))):
                    tr.put(taiko(0.36 + 0.1 * j, size), beat + off, pan=0.3 if j % 2 else -0.3, send=0.25)
                # Coups d'orchestre : toutes les quatre mesures, toutes les deux en tension.
                if not calm and (tense or i % 2 == 0):
                    tr.put(stab([c + 12 for c in ch[:3]], 0.65 if tense else 0.55), beat, send=0.4)
        with tr.layer("calme"):
            tr.put(wind(length * 4 * tr.beat, 0.8 if calm else 0.5), bar0 * 4, send=0.2)
    # Le motif : koto d'abord, shakuhachi en réponse ; en seconde tension, une onde carrée le
    # reprend. La couche tension double les phrases à l'octave, à l'onde carrée.
    for bar, inst, phrase, semis, vel, pan in [
        (10, koto, MOTIF, 0, 0.9, -0.2), (14, koto, ANSWER, 0, 0.85, -0.2),
        (18, flute, MOTIF, 0, 0.8, 0.15), (22, flute, ANSWER, 0, 0.75, 0.15),
        (26, koto, MOTIF, 0, 0.9, -0.3), (28, flute, MOTIF, 12, 0.7, 0.2),
        (33, koto, ANSWER, -12, 0.8, 0), (38, koto, MOTIF, 0, 0.9, -0.2), (40, flute, ANSWER, 12, 0.7, 0.2),
        (46, None, MOTIF, 12, 0.65, 0.1), (50, None, ANSWER, 12, 0.6, 0.1),
        (54, flute, MOTIF, 0, 0.75, 0.2), (56, koto, ANSWER, 0, 0.85, -0.2),
    ]:
        with tr.layer("calme"):
            if inst is None:
                play(tr, pulse, phrase, bar * 4, semis, vel, pan, 0.35, duty=0.25, lp=2600, vib=0.003)
            else:
                play(tr, inst, phrase, bar * 4, semis, vel, pan, 0.4 if inst is flute else 0.3)
        if bar >= 16 and bar != 33:
            with tr.layer("tension"):
                if inst is None:
                    play(tr, pulse, phrase, bar * 4, semis - 12, 0.55, -0.15, 0.35, duty=0.5, lp=2200)
                else:
                    play(tr, pulse, phrase, bar * 4, semis + (12 if semis <= 0 else -12), 0.55, 0.1, 0.35, duty=0.25, lp=2600, vib=0.003)
    # La couche combat répond au motif dans ses silences : koto sec dans les passages clairs,
    # shakuhachi dans les passages phrygiens.
    with tr.layer("combat"):
        for bar, fig in [(6, CLIMB), (12, RUN), (16, CLIMB), (20, RUN), (24, CALL), (30, CLIMB), (42, RUN), (44, CALL), (48, CALL), (52, CLIMB), (58, RUN)]:
            if fig is CALL:
                fill(tr, fig, chords[bar], bar * 4, flute, 0.62, 0.3, 0.4, vib=0.7)
            else:
                fill(tr, fig, chords[bar], bar * 4, koto, 0.6, -0.4, 0.2, legato=0.8, bright=1.6)
    # Le koto égrène l'accord pendant la respiration.
    with tr.layer("calme"):
        for i, m in enumerate([52, 59, 64, 67, 71, 67, 64, 59] * 2):
            tr.put(koto(m, 0.9, 0.55), 32 * 4 + i * 1.0, pan=-0.3 + 0.08 * (i % 8), send=0.45)
    # Montées de souffle vers les sections qui relancent.
    with tr.layer("tension"):
        for bar in (8, 24, 36, 44, 64):
            tr.put(riser(8 * tr.beat, 0.7), (bar - 2) * 4, send=0.3)
    stems = tr.mix(rt=2.6)
    both = {"calme": 1.0, "combat": 1.0}
    # La couche tension est dosée pour se faire entendre par-dessus les deux autres.
    return master_layers(stems, -20.0, level=both, color=both, trims={"tension": 1.6})


# ── Gardien ──────────────────────────────────────────────────────────────────


def gardien():
    """Le gardien — 150 BPM, 64 mesures (1 min 42), en trois couches calées sur le même tampon,
    une par phase du combat. Phase I (gardien.ogg) : l'alarme, puis la pulsation de taiko et de
    grosse caisse, la basse en doubles-croches, un riff de shamisen, le motif à l'onde carrée au
    premier plan ; une respiration à demi-temps, et ça repart. Phase II, qui s'ajoute : le chœur,
    des cuivres qui ponctuent, une seconde voix à la tierce, le shakuhachi qui double. Phase III,
    qui s'ajoute encore : grosse caisse et taiko en doubles-croches, charleston serré, coups
    d'orchestre, arpèges rapides, montées de souffle. La troisième section monte d'un ton dans
    toutes les couches."""
    tr = Track(64, 150, layers=("phase1", "phase2", "phase3"))
    PROG = [chord("E3", "G3", "B3"), chord("C3", "E3", "G3"), chord("D3", "F#3", "A3"), chord("B2", "D#3", "F#3")]
    plan = [(0, 4, 0, "alarme"), (4, 16, 0, "A"), (20, 16, 0, "B"), (36, 16, 2, "C"), (52, 8, 0, "souffle"), (60, 4, 0, "relance")]
    for bar0, length, up, kind in plan:
        for bar in range(bar0, bar0 + length):
            beat = bar * 4
            ch = [m + up for m in PROG[((bar - bar0) // 2) % 4]]
            root = ch[0]
            first = (bar - bar0) % 2 == 0  # la mesure où l'accord change
            if kind in ("alarme", "relance"):
                # Roulement qui enfle, et l'alerte : mi, fa, mi.
                with tr.layer("phase1"):
                    for s in range(16):
                        tr.put(taiko(0.25 + 0.5 * (s / 16), 1.4), beat + s * 0.25, pan=-0.3 + 0.6 * (s % 2), send=0.25)
                    tr.put(stab(chord("E3", "B3", "E4")), beat, send=0.4)
                    tr.put(stab(chord("F3", "C4", "F4"), 0.8), beat + 2.5, send=0.4)
                    tr.put(pad([40, 47], 4 * tr.beat, 0.8, lp=900, attack=0.2), beat, send=0.4)
                with tr.layer("phase2"):
                    tr.put(brass(chord("E3", "B3", "E4"), 1.6 * tr.beat, 0.8), beat, send=0.35)
                    tr.put(brass(chord("F3", "C4", "F4"), 1.2 * tr.beat, 0.75), beat + 2.5, send=0.35)
                    if first:
                        tr.put(choir(chord("E4", "B4", "E5"), 8 * tr.beat, 0.6, attack=1.2), beat, send=0.55)
                with tr.layer("phase3"):
                    for b in range(4):
                        tr.put(kick(0.7), beat + b)
                    for h in np.arange(0, 4, 0.25):
                        tr.put(hat(0.45 if h % 0.5 == 0 else 0.3), beat + h, pan=0.3, send=0.08)
                    for s in range(8):
                        tr.put(ka(0.3 + 0.06 * s), beat + 3 + s * 0.125, pan=0.35 if s % 2 else -0.35)
                continue
            if kind == "souffle":
                # Demi-temps : grands coups, la nappe, le motif en valeurs longues.
                with tr.layer("phase1"):
                    tr.put(taiko(1.0, 0.8), beat, send=0.4)
                    tr.put(taiko(0.6, 1.2), beat + 2, send=0.35)
                    tr.put(ka(0.5), beat + 3, pan=0.4)
                    if first:
                        tr.put(pad(ch, 8 * tr.beat, 0.7, lp=1200), beat, send=0.4)
                    for j in range(8):
                        tr.put(tri(root - 12, 0.9 * tr.beat, 0.7), beat + j * 0.5)
                with tr.layer("phase2"):
                    if first:
                        tr.put(choir([c + 12 for c in ch], 8 * tr.beat, 0.9), beat, send=0.6)
                        tr.put(brass(ch, 3.5 * tr.beat, 0.4, attack=0.3), beat, send=0.45)
                with tr.layer("phase3"):
                    tr.put(kick(0.6), beat)
                    tr.put(kick(0.45), beat + 2)
                    for h in (0.5, 1.5, 2.5, 3.5):
                        tr.put(hat(0.45), beat + h, pan=0.3, send=0.1)
                    for s in range(8):
                        tr.put(taiko(0.2 + 0.04 * s, 1.6), beat + 2 + s * 0.25, pan=-0.35 if s % 2 else 0.35, send=0.2)
                continue
            with tr.layer("phase1"):
                # Batterie : grosse caisse et taiko qui poussent, caisse claire en bois sur 2 et 4.
                for b in (0, 1.5, 2, 3.5):
                    tr.put(kick(0.75), beat + b)
                tr.put(taiko(0.9), beat, pan=-0.15, send=0.3)
                tr.put(taiko(0.6, 1.3), beat + 2, pan=0.15, send=0.3)
                for b in (1, 3):
                    tr.put(ka(0.8), beat + b, pan=0.3)
                    tr.put(hat(0.6, True), beat + b, pan=-0.2, send=0.15)
                # Basse en doubles-croches : la fondamentale et ses voisines dans la gamme.
                line = [0, 0, 7, 0, 0, 1, 0, 7, 0, 0, 7, 0, 2, 0, 1, 0] if kind != "B" else [0, 0, 7, 0, 4, 0, 7, 0, 0, 0, 7, 0, 1, 0, 2, 0]
                base = [m - up for m in ch]
                for s, st in enumerate(line):
                    tr.put(tri(degree(base[0] - 12, st, scale_for(base)) + up, 0.2 * tr.beat, 0.85), beat + s * 0.25, send=0.03)
                # Shamisen (koto pincé sec) : un riff en croches, retourné dans la deuxième section.
                if kind != "B":
                    riff = [ch[0] + 12, ch[2] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24, ch[2] + 12, ch[1] + 12, ch[0] + 12]
                else:
                    riff = [ch[0] + 12, ch[0] + 24, ch[2] + 12, ch[0] + 24, ch[1] + 12, ch[0] + 24, ch[2] + 12, ch[1] + 12]
                for j, m in enumerate(riff):
                    tr.put(koto(m, 0.35 * tr.beat, 0.6, bright=1.5), beat + j * 0.5, pan=-0.45, send=0.15)
            with tr.layer("phase2"):
                # Le chœur tient l'accord ; les cuivres ponctuent ses changements.
                if (bar - bar0) % 4 == 0:
                    tr.put(choir([c + 12 for c in ch] + [ch[0] + 24], 16 * tr.beat, 0.8), beat, send=0.55)
                if first:
                    for b, d, v in ((0, 1.4, 0.7), (2.5, 0.4, 0.5), (6, 0.4, 0.5), (6.5, 1.2, 0.6)):
                        tr.put(brass(ch, d * tr.beat, v), beat + b, pan=0.2, send=0.3)
            with tr.layer("phase3"):
                # Percussions rapides : grosse caisse doublée, taiko et charleston en doubles-croches.
                for b in (0.75, 2.75):
                    tr.put(kick(0.6), beat + b)
                for h in np.arange(0, 4, 0.25):
                    tr.put(hat(0.3 if h % 0.5 == 0 else 0.18), beat + h, pan=0.3, send=0.08)
                for s in range(0, 16, 2):
                    tr.put(taiko(0.42, 1.6), beat + s * 0.25 + 0.25, pan=-0.4, send=0.2)
                if first:
                    tr.put(stab([c + 12 for c in ch], 0.9), beat, send=0.45)
                # Arpèges rapides de console, en haut.
                notes = [ch[0] + 24, ch[1] + 24, ch[2] + 24, ch[0] + 36]
                for s in range(16):
                    tr.put(pulse(notes[s % 4], 0.18 * tr.beat, 0.4, duty=0.125, lp=3000), beat + s * 0.25, pan=0.45 if s % 2 else -0.45, send=0.25)
        # Le motif, chanté par une onde carrée ; la phase II l'harmonise à la tierce et le double
        # au shakuhachi une phrase sur deux.
        if kind in ("A", "B", "C"):
            for k, phrase in enumerate([MOTIF, ANSWER, MOTIF, CADENCE] * (length // 8)):
                at = (bar0 + k * 2) * 4
                with tr.layer("phase1"):
                    play(tr, pulse, phrase, at, 12 + up, 0.9, 0.1, 0.3, duty=0.25, lp=3000, vib=0.004)
                with tr.layer("phase2"):
                    sc = HARMONIC if phrase is CADENCE else AEOLIAN
                    for b, d, n in phrase:
                        m = degree(midi(n), -2, sc) + 12 + up
                        tr.put(pulse(m, d * tr.beat, 0.5 * RNG.uniform(0.9, 1.05), duty=0.5, lp=2400), at + b, -0.25, send=0.3)
                    if k % 2 == 1:
                        play(tr, flute, phrase, at, 12 + up, 0.5, 0.35, 0.4)
        if kind == "souffle":
            with tr.layer("phase1"):
                play(tr, flute, MOTIF, bar0 * 4, 12, 0.8, 0.1, 0.45, scale=2.0)
    # Montées de souffle vers chaque section (phase III).
    with tr.layer("phase3"):
        for bar in (20, 36, 52):
            tr.put(riser(8 * tr.beat, 0.8), (bar - 2) * 4, send=0.3)
    stems = tr.mix(rt=1.8, damp=6500)
    # La phase III est dosée pour se faire entendre par-dessus les deux autres.
    return master_layers(stems, -18.5, level={"phase1": 1.0}, color={"phase1": 1.0}, trims={"phase3": 1.6})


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


# ── Le générique de début ────────────────────────────────────────────────────

# Mesures où tombent les coupes du montage (src/game/story.ts, `OP`) : à garder en accord.
OP_BPM = 140
OP_BARS = 26


def generique():
    """Le générique de début, façon ouverture d'anime — 140 BPM, 26 mesures (44,6 s), mi mineur,
    d'un seul tenant (le jeu ne le boucle pas). Deux coups de taiko dans le noir et un roulement
    (mesures 0-1) ; le motif à l'onde carrée sur la batterie, le koto en riff (A, 2-9) ; les
    gardiens sur une montée sombre, chœur et cuivres qui frappent deux fois par mesure, coupée
    net sur le dernier temps (10-13) ; le refrain plein, le motif aux cuivres et à l'onde carrée
    une octave au-dessus, arpèges de console (14-21) ; l'accord final qui sonne sous le logo
    (22-25). Les coupes du montage tombent sur ces mesures."""
    tr = Track(OP_BARS, OP_BPM)
    PROG = [chord("E3", "G3", "B3"), chord("C3", "E3", "G3"), chord("D3", "F#3", "A3"), chord("B2", "D#3", "F#3")]

    # Le noir : deux grands coups, deux cloches, un roulement qui monte.
    tr.put(taiko(1.0, 0.75), 0, send=0.55)
    tr.put(pad(chord("E2", "B2", "E3"), 8 * tr.beat, 0.55, lp=650, attack=0.6, release=1.0), 0, send=0.5)
    tr.put(bell(midi("B4"), 3.0, 0.45), 0, pan=0.25, send=0.6)
    tr.put(bell(midi("E5"), 3.0, 0.35), 2, pan=-0.25, send=0.6)
    tr.put(taiko(0.85, 0.85), 4, send=0.5)
    for s in range(8):
        tr.put(taiko(0.25 + 0.6 * s / 8, 1.4), 6 + s * 0.25, pan=-0.3 if s % 2 else 0.3, send=0.25)
    tr.put(riser(4 * tr.beat, 0.6), 4, send=0.3)

    # A : la course à travers les terres.
    for bar in range(2, 10):
        beat = bar * 4
        ch = PROG[(bar - 2) % 4]
        root = ch[0]
        for b in (0, 1.5, 2, 3.5):
            tr.put(kick(0.6), beat + b)
        tr.put(taiko(0.7), beat, pan=-0.15, send=0.3)
        for b in (1, 3):
            tr.put(ka(0.6), beat + b, pan=0.3)
        for h in np.arange(0, 4, 0.5):
            tr.put(hat(0.4 if h % 1 == 0.5 else 0.3), beat + h, pan=0.3, send=0.08)
        for j, iv in enumerate((0, 0, 12, 0, 7, 0, 12, 7)):
            tr.put(tri(root - 12 + iv, 0.4 * tr.beat, 0.8), beat + j * 0.5, send=0.03)
        riff = [ch[0] + 12, ch[2] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24, ch[2] + 12, ch[1] + 12, ch[2] + 12]
        for j, m in enumerate(riff):
            tr.put(koto(m, 0.35 * tr.beat, 0.45, bright=1.5), beat + j * 0.5, pan=-0.45, send=0.15)
        if bar in (2, 6):
            tr.put(stab([c + 12 for c in ch], 0.85), beat, send=0.4)
    for at, phrase in ((2, MOTIF), (4, ANSWER), (6, MOTIF), (8, CADENCE)):
        play(tr, pulse, phrase, at * 4, 12, 0.7, 0.1, 0.3, duty=0.25, lp=3000, vib=0.004)
    play(tr, flute, MOTIF, 6 * 4, 12, 0.45, 0.35, 0.4)
    play(tr, flute, CADENCE, 8 * 4, 12, 0.45, 0.35, 0.4)

    # Les gardiens : montée sombre, deux coups de cuivres par mesure (un gardien par coup).
    PRE = [chord("C3", "E3", "G3"), chord("D3", "F#3", "A3"), chord("E3", "G3", "B3"), chord("B2", "D#3", "F#3")]
    for i, bar in enumerate(range(10, 14)):
        beat = bar * 4
        ch = PRE[i]
        tr.put(choir([c + 12 for c in ch], 4 * tr.beat, 0.7, attack=0.4), beat, send=0.55)
        for b in (0, 2):
            tr.put(brass(ch, 0.9 * tr.beat, 0.8), beat + b, pan=0.15, send=0.35)
            tr.put(taiko(1.0, 1.0), beat + b, send=0.35)
        for b in range(4):
            tr.put(kick(0.6), beat + b)
            tr.put(tri(ch[0] - 12, 0.8 * tr.beat, 0.8), beat + b, send=0.03)
        if bar >= 12:
            for h in np.arange(0, 4, 0.25):
                tr.put(hat(0.15 + 0.25 * ((bar - 12) * 4 + h) / 8), beat + h, pan=0.3, send=0.08)
    # Roulement, puis plus rien sur le dernier demi-temps : le refrain tombe dans le vide.
    for s in range(6):
        tr.put(taiko(0.4 + 0.1 * s, 1.5), 13 * 4 + 2 + s * 0.25, pan=-0.3 if s % 2 else 0.3, send=0.2)
    tr.put(riser(7.5 * tr.beat, 0.75), 12 * 4, send=0.3)

    # Le refrain : tout donne.
    LINE = [0, 0, 7, 0, 0, 1, 0, 7, 0, 0, 7, 0, 2, 0, 1, 0]
    for bar in range(14, 22):
        beat = bar * 4
        ch = PROG[(bar - 14) % 4]
        for b in (0, 0.75, 1.5, 2, 2.75, 3.5):
            tr.put(kick(0.85), beat + b)
        tr.put(taiko(1.0), beat, pan=-0.15, send=0.3)
        tr.put(taiko(0.6, 1.3), beat + 2, pan=0.15, send=0.3)
        for b in (1, 3):
            tr.put(ka(0.8), beat + b, pan=0.3)
            tr.put(hat(0.55, True), beat + b, pan=-0.2, send=0.15)
        for h in np.arange(0, 4, 0.25):
            tr.put(hat(0.3 if h % 0.5 == 0 else 0.18), beat + h, pan=0.3, send=0.08)
        for s, st in enumerate(LINE):
            tr.put(tri(degree(ch[0] - 12, st, scale_for(ch)), 0.2 * tr.beat, 0.85), beat + s * 0.25, send=0.03)
        tr.put(brass(ch, 1.6 * tr.beat, 0.8), beat, pan=0.2, send=0.3)
        tr.put(brass(ch, 0.4 * tr.beat, 0.6), beat + 3.5, pan=0.2, send=0.3)
        if bar % 2 == 0:
            tr.put(choir([c + 12 for c in ch] + [ch[0] + 24], 8 * tr.beat, 0.7), beat, send=0.55)
        notes = [ch[0] + 24, ch[1] + 24, ch[2] + 24, ch[0] + 36]
        for s in range(16):
            tr.put(pulse(notes[s % 4], 0.18 * tr.beat, 0.32, duty=0.125, lp=3000), beat + s * 0.25, pan=0.45 if s % 2 else -0.45, send=0.25)
    tr.put(stab(chord("E4", "G4", "B4", "E5"), 1.0), 14 * 4, send=0.45)
    for at, phrase in ((14, MOTIF), (16, ANSWER), (18, MOTIF), (20, CADENCE)):
        play(tr, pulse, phrase, at * 4, 12, 0.95, 0.05, 0.3, duty=0.25, lp=3400, vib=0.004)
        play(tr, pulse, phrase, at * 4, 24, 0.35, 0.3, 0.4, duty=0.125, lp=4200)
        for b, d, n in phrase:
            tr.put(brass([midi(n) + 12], d * tr.beat, 0.8 * RNG.uniform(0.9, 1.05), attack=0.03), at * 4 + b, pan=-0.15, send=0.3)

    # L'accord final, sous le logo : il sonne, et s'éteint avant la fin du tampon.
    end = 22 * 4
    tr.put(stab(chord("E3", "B3", "E4", "G4", "B4"), 1.0), end, send=0.5)
    tr.put(taiko(1.0, 0.7), end, send=0.55)
    tr.put(kick(0.9), end)
    tr.put(choir(chord("E4", "G4", "B4", "E5"), 9 * tr.beat, 0.8, attack=0.1, release=2.0), end, send=0.6)
    tr.put(pad(chord("E2", "B2", "E3", "G3"), 9 * tr.beat, 0.7, lp=1100, attack=0.05, release=2.2), end, send=0.5)
    for k, n in enumerate(("E5", "B5", "E6")):
        tr.put(bell(midi(n), 3.5, 0.4 - 0.08 * k), end + 2 + k, pan=(-0.3, 0.3, 0.0)[k], send=0.65)
    return master(tr.mix(rt=2.0, damp=6000), -18.5)


TRACKS = {"ambiance": ambiance, "gardien": gardien, "epices": epices, "defaite": defaite, "generique": generique}
# Qualité Vorbis de chaque fichier (5 par défaut) : les couches ajoutées, en partie masquées par
# la base, se contentent de moins ; l'ensemble ajoute environ 5 Mo à la bande originale.
QUALITY = {"ambiance": 4, "ambiance-combat": 3, "ambiance-tension": 2, "gardien": 4, "gardien-phase2": 3, "gardien-phase3": 2}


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
        out = TRACKS[name]()
        if not isinstance(out, dict):
            save(out, name, debug, QUALITY.get(name, 5))
            continue
        # Une piste en couches : la première est la piste de base, les autres « <nom>-<couche> ».
        layers = list(out)
        for i, (layer, x) in enumerate(out.items()):
            file = name if i == 0 else f"{name}-{layer}"
            save(x, file, debug, QUALITY.get(file, 5))
        # Ce que le jeu entend : la base, puis chaque couche ajoutée à plein gain.
        acc = 0
        for i, layer in enumerate(layers):
            acc = acc + out[layer]
            print(f"  {' + '.join(layers[: i + 1])} : {stats(acc)}")


if __name__ == "__main__":
    main()
