#!/usr/bin/env python3
"""Fabrique les sons de Cayenne : bruitages de combat, signaux d'attaque des ennemis, pas selon le
sol, ambiances des huit terres.

Tout est synthétisé (aucun échantillon), avec les outils de scripts/music.py : bruits filtrés,
corps résonants, partiels métalliques, chocs graves. Chaque son important a plusieurs variantes,
que le jeu tire au hasard et désaccorde légèrement : jamais deux coups identiques.

Les nappes d'ambiance sont des boucles sans couture (filtrage circulaire, modulations qui font un
nombre entier de cycles, événements qui retombent sur le début) ; les bruits ponctuels d'une
terre (oiseaux, grenouilles, gouttes, carillons…) sont des fichiers à part, que le jeu sème au
hasard, à gauche ou à droite.

Usage : python3 -I scripts/sfx.py [--only préfixe]
Sortie : src/assets/sound/<nom>.ogg (ffmpeg requis)
"""
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from music import SR, TAU, bandpass, bell, fade, highpass, hz, lowpass, midi, pulse  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "sound"
RNG = np.random.default_rng(11)


def t_(seconds):
    return np.arange(int(seconds * SR)) / SR


def noise(seconds):
    return RNG.standard_normal(int(seconds * SR))


def expd(t, tau):
    return np.exp(-t / tau)


def sweep(f0, f1, t, curve=1.0):
    """Phase d'une sinusoïde dont la fréquence glisse de f0 à f1 sur la durée de `t`."""
    k = (t / t[-1]) ** curve
    f = f0 * (f1 / f0) ** k
    return TAU * np.cumsum(f) / SR


def moving_band(x, f0, f1, width=0.6, steps=24):
    """Bruit dont la bande passante glisse de f0 à f1 (un souffle qui passe) : la note est
    découpée en tranches filtrées chacune à sa fréquence, fondues entre elles."""
    n = len(x)
    out = np.zeros(n)
    edges = np.linspace(0, n, steps + 1).astype(int)
    for i in range(steps):
        a, b = edges[i], edges[i + 1]
        lo = max(30, int(a - (b - a) * 0.5))
        hi = min(n, int(b + (b - a) * 0.5))
        fc = f0 * (f1 / f0) ** (i / max(1, steps - 1))
        seg = bandpass(x[lo:hi], fc * (1 - width / 2), fc * (1 + width / 2))
        w = np.hanning(hi - lo)
        out[lo:hi] += seg * w
    return out


def metal(f, seconds, ratios=(1.0, 2.76, 5.40, 8.93), decay=0.35, bright=1.0):
    """Partiels inharmoniques d'une pièce de métal frappée."""
    t = t_(seconds)
    return sum(np.sin(TAU * f * r * t + RNG.uniform(0, TAU)) * expd(t, decay / (1 + 0.6 * i)) / (1 + i * 0.6 / bright) for i, r in enumerate(ratios))


def thump(f0, f1, seconds, tau):
    t = t_(seconds)
    return np.sin(sweep(f0, f1, t, 0.4)) * expd(t, tau)


def grains(seconds, rate, lo, hi, tau=0.002, amp_var=0.6):
    """Crépitement : de petits clics filtrés semés au hasard (neige, braises, débris, pluie)."""
    n = int(seconds * SR)
    out = np.zeros(n)
    k = RNG.poisson(rate * seconds)
    g = int(0.02 * SR)
    tg = np.arange(g) / SR
    for _ in range(k):
        p = RNG.integers(0, max(1, n - g))
        out[p : p + g] += RNG.standard_normal(g) * expd(tg, tau) * (1 - amp_var * RNG.random())
    return bandpass(out, lo, hi)


def norm(x, peak=0.9):
    m = np.abs(x).max()
    return x * (peak / m) if m > 0 else x


def save(name, x, q=4):
    """Écrit `name`.ogg (mono, ou stéréo si `x` a deux lignes)."""
    OUT.mkdir(parents=True, exist_ok=True)
    x = np.atleast_2d(x)
    pcm = (np.clip(x.T, -1, 1) * 32767).astype("<i2").tobytes()
    wav = OUT / f"{name}.wav"
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(x.shape[0])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), "-c:a", "libvorbis", "-q:a", str(q), str(OUT / f"{name}.ogg")], check=True)
    wav.unlink()


# ── Combat : Cayenne ─────────────────────────────────────────────────────────


def slash(v):
    """Coup de lame : un souffle qui monte et passe, et le chant bref de l'acier."""
    d = 0.24
    t = t_(d)
    air = moving_band(noise(d), 900 + 200 * v, 5200 - 300 * v, 0.7) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.5
    ring = metal(3200 + 260 * v, d, (1.0, 1.51, 2.37), 0.07) * 0.18 * np.clip((t - 0.06) / 0.01, 0, 1)
    return norm(fade(air + ring), 0.8)


def slash_heavy(v):
    """Troisième coup : un souffle plus grave et plus long, un « whoomp » dans les basses."""
    d = 0.36
    t = t_(d)
    air = moving_band(noise(d), 500 + 80 * v, 3600, 0.8) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.2
    body = thump(120, 55, d, 0.12) * 0.5 * np.clip((t - 0.08) / 0.01, 0, 1)
    ring = metal(2600 + 200 * v, d, (1.0, 1.51, 2.37, 3.1), 0.1) * 0.15
    return norm(fade(air + body + ring), 0.85)


def thrust(v):
    """Estocade : un sifflement court et sec, la pointe qui tinte."""
    d = 0.18
    t = t_(d)
    air = moving_band(noise(d), 1800, 6500, 0.5) * expd(t, 0.06) * np.clip(t / 0.01, 0, 1)
    ring = metal(4200 + 300 * v, d, (1.0, 1.4, 2.2), 0.06) * 0.25
    return norm(fade(air + ring), 0.8)


def hit(v):
    """Un coup qui porte : un claquement, un corps qui encaisse, un grain de chair."""
    d = 0.22
    t = t_(d)
    click = highpass(noise(d), 2500) * expd(t, 0.002)
    body = thump(150 + 25 * v, 55, d, 0.07)
    crunch = bandpass(noise(d), 500, 2600) * expd(t, 0.035)
    return norm(fade(click * 0.6 + body * 0.9 + crunch * 0.7, 0.0005), 0.9)


def sat(x, drive):
    """Saturation douce : arrondit les crêtes et ajoute des harmoniques (un coup qui claque)."""
    return np.tanh(x * drive) / np.tanh(drive)


def drop(f0, f1, t, tau):
    """Phase d'une frappe dont la hauteur tombe vite de f0 vers f1 (constante de temps `tau`)."""
    return TAU * np.cumsum(f1 + (f0 - f1) * np.exp(-t / tau)) / SR


def room(x, rt=0.28, mix=0.18, damp=3500):
    """Une petite pièce autour du son : une queue courte et sombre, sans écho distinct."""
    m = int(rt * 1.5 * SR)
    t = np.arange(m) / SR
    ir = lowpass(RNG.standard_normal(m), damp, 1) * np.exp(-6.9 * t / rt) * (t > 0.006)
    ir /= np.sqrt((ir**2).sum())
    n = len(x) + m
    wet = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[: len(x)]
    return x + wet * mix


def crit(v):
    """Coup critique, rétro 16 bits (choisi par Mothzr parmi six pistes) : un choc de console qui
    tombe (bruit échantillonné à 11 kHz et écrasé sur 5 bits, onde carrée qui chute), puis un petit
    « ti-ding » si–mi, dans la tonalité de la bande originale."""
    rng = np.random.default_rng(404 + v)
    d = 0.32
    t = t_(d)
    nz = rng.standard_normal(len(t))
    hold = np.repeat(nz[::4], 4)[: len(nz)]
    crushed = np.round(lowpass(hold, 6000) * 16) / 16 * expd(t, 0.035)
    sq = np.sign(np.sin(drop(900 - 40 * v, 160 - 10 * v, t, 0.02))) * expd(t, 0.05)
    hitx = crushed * 0.6 + lowpass(sq, 3500) * 0.45
    ding = np.zeros(len(t))
    a = pulse(midi('B5'), 0.035, 0.9, 0.25, 5000, rel=0.01)
    b = pulse(midi('E6'), 0.09, 0.9, 0.25, 5000, rel=0.08, decay=0.05)
    i0, i1 = int(0.035 * SR), int(0.07 * SR)
    ding[i0 : i0 + len(a)] += a[: len(ding) - i0]
    ding[i1 : i1 + len(b)] += b[: len(ding) - i1]
    return norm(fade(hitx + ding * 1.6, 0.0005, 0.03), 0.85)


def kill(v):
    """Un ennemi vole en éclats : un « pop », une bouffée qui retombe, des débris qui crépitent."""
    d = 0.5
    t = t_(d)
    pop = thump(220 + 30 * v, 60, d, 0.06)
    puff = moving_band(noise(d), 4000, 380, 0.9, 16) * expd(t, 0.12)
    debris = grains(d, 90, 900, 5000, 0.003) * np.clip((t - 0.05) / 0.02, 0, 1) * expd(t, 0.18)
    return norm(fade(pop * 0.9 + puff * 0.8 + debris * 0.9, 0.0005), 0.9)


def parry(v):
    """Parade : un projectile tranché net — un tintement de métal clair."""
    d = 0.5
    t = t_(d)
    clang = metal(1250 + 120 * v, d, (1.0, 2.76, 5.40, 8.93), 0.3, 1.4)
    tick = highpass(noise(d), 3000) * expd(t, 0.003)
    return norm(fade(clang * 0.8 + tick * 0.5, 0.0005), 0.8)


def dash(v):
    """Ruée : un souffle qui file, de gauche à droite dans la bande."""
    d = 0.3
    t = t_(d)
    air = moving_band(noise(d), 350, 2400 + 300 * v, 0.9) * np.sin(np.pi * np.clip(t / d, 0, 1))
    return norm(fade(air, 0.005, 0.03), 0.7)


def hurt(v):
    """Cayenne touché : un choc sourd, un craquement, une note qui grince."""
    d = 0.45
    t = t_(d)
    body = thump(110, 45, d, 0.12)
    crunch = bandpass(noise(d), 300, 1800) * expd(t, 0.05)
    sting = (np.sin(TAU * 311 * t) + np.sin(TAU * 330 * t)) * expd(t, 0.14) * 0.25  # mi et ré# : ça grince
    return norm(fade(body + crunch * 0.8 + sting, 0.0005), 0.95)


def gun(v):
    """Coup de pistolet : une détonation sèche, un corps qui claque, une queue grave, la culasse."""
    d = 0.32
    t = t_(d)
    crack = highpass(noise(d), 1800) * expd(t, 0.004)
    body = bandpass(noise(d), 280, 2200) * expd(t, 0.03)
    tail = thump(110, 45, d, 0.09) * 0.7
    mech = np.zeros(len(t))
    p = int((0.07 + 0.01 * v) * SR)
    mech[p : p + 400] += highpass(noise(400 / SR), 4000) * expd(t_(400 / SR), 0.002) * 0.4
    return norm(fade(crack * 0.9 + body * 0.8 + tail + mech, 0.0003), 0.85)


def blast(v):
    """Tromblon : un coup large et grave, de la grenaille qui crépite."""
    d = 0.7
    t = t_(d)
    boom = lowpass(noise(d), 1800) * expd(t, 0.12)
    sub = thump(80, 35, d, 0.2)
    shot = grains(d, 160, 1500, 7000, 0.002) * expd(t, 0.08)
    crack = highpass(noise(d), 1500) * expd(t, 0.005)
    return norm(fade(boom + sub * 0.9 + shot * 0.7 + crack * 0.6, 0.0003), 0.92)


def throw(v):
    """Kunaï lancé : un sifflement aigu, bref, qui file."""
    d = 0.2
    t = t_(d)
    air = moving_band(noise(d), 2500, 7500 - 400 * v, 0.4) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    return norm(fade(air, 0.003, 0.02), 0.6)


def reload():
    d = 0.35
    t = t_(d)
    out = np.zeros(len(t))
    for at, f in ((0.0, 3800), (0.12, 2900), (0.2, 4600)):
        p = int(at * SR)
        n = int(0.05 * SR)
        out[p : p + n] += (highpass(noise(0.05), 2000) * expd(t_(0.05), 0.004) + np.sin(TAU * f * t_(0.05)) * expd(t_(0.05), 0.01) * 0.4)[: len(out) - p]
    return norm(fade(out), 0.6)


def empty():
    d = 0.12
    t = t_(d)
    return norm(fade(highpass(noise(d), 2500) * expd(t, 0.003) + np.sin(TAU * 2200 * t) * expd(t, 0.012) * 0.5), 0.5)


def dodge():
    """Esquive parfaite : un souffle aspiré à l'envers, une note qui se plie, une étincelle."""
    d = 0.7
    t = t_(d)
    rev = moving_band(noise(d), 600, 4800, 0.6) * (t / d) ** 2 * (t < d * 0.55)
    bend = np.sin(sweep(1400, 700, t, 0.5)) * expd(np.maximum(0, t - 0.35), 0.18) * (t > 0.35) * 0.5
    spark = bell(88, 0.5, 1.0)
    out = rev + bend
    p = int(0.36 * SR)
    out[p : p + len(spark)] += spark[: len(out) - p] * 3
    return norm(fade(out, 0.01), 0.75)


def ult():
    """Mille Piments : une aspiration qui enfle, un impact énorme, un accord de cloches qui flamboie."""
    d = 2.2
    t = t_(d)
    swell = moving_band(noise(d), 200, 5000, 0.8) * np.clip(t / 0.6, 0, 1) ** 2 * (t < 0.62)
    imp = np.zeros(len(t))
    p = int(0.6 * SR)
    hitp = thump(70, 30, d - 0.6, 0.45) + lowpass(noise(d - 0.6), 2500) * expd(t_(d - 0.6), 0.2) * 0.8
    imp[p:] += hitp
    chord = np.zeros(len(t))
    for m, delay in ((64, 0.6), (71, 0.66), (76, 0.72), (79, 0.78), (83, 0.84)):
        b = bell(m, 1.4, 1.0) * 2.2
        q = int(delay * SR)
        chord[q : q + len(b)] += b[: len(chord) - q]
    return norm(fade(swell * 0.8 + imp + chord, 0.01, 0.1), 0.95)


def boom(v):
    """Explosion : un souffle grave qui roule, des débris."""
    d = 1.1
    t = t_(d)
    body = lowpass(noise(d), 900 + 200 * v) * expd(t, 0.25)
    sub = thump(65, 28, d, 0.35)
    crack = highpass(noise(d), 1200) * expd(t, 0.01)
    debris = grains(d, 70, 700, 4000, 0.004) * expd(t, 0.4)
    return norm(fade(body + sub * 0.9 + crack * 0.5 + debris * 0.6, 0.0005), 0.95)


def shock():
    """Onde de choc au sol : un grondement qui s'étale."""
    d = 0.9
    t = t_(d)
    rum = lowpass(noise(d), 260) * np.clip(t / 0.03, 0, 1) * expd(t, 0.3) * 2.5
    sub = thump(55, 32, d, 0.3)
    grit = bandpass(noise(d), 400, 1500) * expd(t, 0.12) * 0.4
    return norm(fade(rum + sub + grit, 0.002), 0.85)


def shoot(v):
    """Tir ennemi : un « bloup » qui descend, un peu de souffle."""
    d = 0.16
    t = t_(d)
    tone = np.sin(sweep(1100 - 120 * v, 320, t, 0.6)) * expd(t, 0.05)
    air = bandpass(noise(d), 1500, 5000) * expd(t, 0.02) * 0.4
    return norm(fade(tone + air, 0.001), 0.55)


def zap():
    """Rayon : un bourdonnement électrique qui grésille."""
    d = 0.6
    t = t_(d)
    buzz = sum(np.sin(TAU * 110 * k * t) / k for k in range(1, 16)) * (1 + 0.6 * np.sin(TAU * 31 * t))
    hiss = highpass(noise(d), 3000) * (0.4 + 0.6 * (RNG.random(len(t)) > 0.92))
    env = np.clip(t / 0.02, 0, 1) * expd(t, 0.25)
    return norm(fade((lowpass(buzz, 3000) * 0.5 + hiss * 0.3) * env), 0.6)


def spawn():
    """Portail : un chatoiement qui monte."""
    d = 0.6
    t = t_(d)
    tone = np.sin(sweep(300, 900, t, 0.7) + 2 * np.sin(TAU * 7 * t)) * np.sin(np.pi * t / d)
    shim = bandpass(noise(d), 3000, 8000) * np.sin(np.pi * t / d) * 0.3
    return norm(fade(tone * 0.5 + shim), 0.4)


def cut(v):
    """Herbe fauchée : un souffle bref, des brins qui bruissent."""
    d = 0.22
    t = t_(d)
    swish = moving_band(noise(d), 1500, 4500, 0.6) * np.sin(np.pi * np.clip(t / 0.12, 0, 1)) * (t < 0.12)
    rustle = grains(d, 260, 2000, 7000, 0.0015) * expd(t, 0.07)
    return norm(fade(swish * 0.6 + rustle), 0.55)


def crack(v):
    """Pot ou caisse qui se brise : un craquement, des éclats qui tintent."""
    d = 0.55
    t = t_(d)
    hit_ = bandpass(noise(d), 400, 3000) * expd(t, 0.03) + thump(180, 70, d, 0.05) * 0.6
    shards = np.zeros(len(t))
    for _ in range(9):
        p = int(RNG.uniform(0.02, 0.3) * SR)
        f = RNG.uniform(2200, 5200)
        n = int(0.12 * SR)
        shards[p : p + n] += (np.sin(TAU * f * t_(0.12)) * expd(t_(0.12), 0.02) * RNG.uniform(0.2, 0.5))[: len(shards) - p]
    return norm(fade(hit_ + shards + grains(d, 60, 800, 3000) * expd(t, 0.15) * 0.5, 0.0005), 0.8)


def gong():
    """Gong d'alarme (un gardien arrive) : grave, inharmonique, long."""
    d = 3.2
    t = t_(d)
    g = metal(98, d, (1.0, 1.58, 2.24, 2.92, 3.6, 4.4), 1.4, 0.8) * (1 - expd(t, 0.02))
    swell = lowpass(noise(d), 600) * expd(t, 0.8) * 0.15
    return norm(fade(g + swell + thump(70, 45, d, 0.4) * 0.6, 0.002, 0.3), 0.9)


def taiko_call():
    """Nouvelle vague : deux coups de taiko, le second plus fort."""
    d = 1.2
    t = t_(d)
    out = np.zeros(len(t))
    for at, a in ((0.0, 0.6), (0.22, 1.0)):
        p = int(at * SR)
        h = thump(130, 55, d - at, 0.22) + lowpass(noise(d - at), 1600) * expd(t_(d - at), 0.03) * 0.4
        out[p:] += h * a
    return norm(fade(out, 0.001, 0.1), 0.85)


def clear():
    """Vague terminée : un koto qui égrène la gamme vers le haut, une cloche."""
    from music import koto

    d = 1.8
    out = np.zeros(int(d * SR))
    for i, m in enumerate((64, 67, 69, 71, 74, 76)):
        k = koto(m, 0.5, 0.9)
        p = int(i * 0.075 * SR)
        out[p : p + len(k)] += k[: len(out) - p]
    b = bell(88, 1.4, 1.0) * 2
    p = int(0.45 * SR)
    out[p : p + len(b)] += b[: len(out) - p]
    return norm(fade(out, 0.002, 0.2), 0.75)


# ── Pas ──────────────────────────────────────────────────────────────────────
# Une foulée : un appui sourd, et la matière du sol au-dessus.


def step(kind, v):
    d = 0.2
    t = t_(d)
    heel = thump(95 + 10 * v, 55, d, 0.03) * 0.6
    if kind == "herbe":
        top = grains(d, 380, 1800, 6500, 0.0012) * expd(t, 0.05) * 1.2 + bandpass(noise(d), 800, 3000) * expd(t, 0.02) * 0.3
    elif kind == "terre":
        top = bandpass(noise(d), 350, 1800) * expd(t, 0.025) + grains(d, 120, 1200, 4000, 0.001) * expd(t, 0.04) * 0.5
    elif kind == "pierre":
        top = highpass(noise(d), 1200) * expd(t, 0.006) * 0.8 + np.sin(TAU * (310 + 40 * v) * t) * expd(t, 0.02) * 0.25
        heel *= 0.7
    elif kind == "dalle":
        top = highpass(noise(d), 1600) * expd(t, 0.008) + np.sin(TAU * (520 + 50 * v) * t) * expd(t, 0.025) * 0.3
        heel *= 0.6
    elif kind == "bois":
        top = (np.sin(TAU * (205 + 15 * v) * t) * expd(t, 0.05) + 0.6 * np.sin(TAU * (430 + 20 * v) * t) * expd(t, 0.03)) * 0.7 + highpass(noise(d), 2000) * expd(t, 0.004) * 0.5
        heel *= 0.5
    elif kind == "eau":
        splash = bandpass(noise(d), 900, 6000) * expd(t, 0.05) * np.clip(t / 0.008, 0, 1)
        blips = np.zeros(len(t))
        for _ in range(4):
            p = int(RNG.uniform(0.01, 0.09) * SR)
            n = int(0.04 * SR)
            f0 = RNG.uniform(500, 1300)
            blips[p : p + n] += (np.sin(sweep(f0, f0 * 1.8, t_(0.04), 1)) * expd(t_(0.04), 0.01) * 0.35)[: len(blips) - p]
        top = splash + blips
        heel *= 0.4
    elif kind == "boue":
        top = lowpass(noise(d), 900) * expd(t, 0.05) * 0.9 + np.sin(sweep(260, 140, t, 1)) * expd(t, 0.04) * 0.4
    elif kind == "neige":
        top = grains(d, 900, 1200, 6000, 0.0008) * np.clip(t / 0.02, 0, 1) * expd(t, 0.07) * 1.3
        heel *= 0.5
    elif kind == "cendre":
        top = lowpass(noise(d), 2400) * expd(t, 0.05) * 0.6 + grains(d, 240, 900, 3500, 0.001) * expd(t, 0.05) * 0.6
    elif kind == "glace":
        top = highpass(noise(d), 2500) * expd(t, 0.004) * 0.7 + (np.sin(TAU * 1900 * t) + 0.5 * np.sin(TAU * 3150 * t)) * expd(t, 0.035) * 0.18 + bandpass(noise(d), 3000, 8000) * expd(t, 0.06) * 0.2
        heel *= 0.6
    elif kind == "cristal":
        top = sum(np.sin(TAU * f * t + RNG.uniform(0, TAU)) * expd(t, 0.05) for f in RNG.uniform(2500, 5200, 3)) * 0.2 + highpass(noise(d), 3000) * expd(t, 0.003) * 0.5
        heel *= 0.6
    elif kind == "braise":
        top = grains(d, 300, 1500, 7000, 0.001) * expd(t, 0.08) + highpass(noise(d), 4000) * expd(t, 0.12) * 0.15 + lowpass(noise(d), 1500) * expd(t, 0.03) * 0.4
    else:  # néant : un pas étouffé, un souffle qui s'inverse
        top = lowpass(noise(d), 700) * expd(t, 0.04) * 0.7 + bandpass(noise(d), 1500, 4000) * (t / d) ** 3 * 0.3
        heel *= 0.8
    return norm(fade(heel + top, 0.001, 0.02), 0.8)


STEPS = ["herbe", "terre", "pierre", "dalle", "bois", "eau", "boue", "neige", "cendre", "glace", "cristal", "braise", "neant"]


# ── Ambiances : nappes en boucle ─────────────────────────────────────────────

LOOP = 24.0  # secondes


def lfo(cycles, n, phase=0.0):
    """Modulation qui fait un nombre entier de cycles sur la boucle : elle se raccorde."""
    return np.sin(TAU * cycles * np.arange(n) / n + phase)


def loopf(f):
    """Fréquence arrondie pour faire un nombre entier de cycles sur la boucle (pas de clic au raccord)."""
    return round(f * LOOP) / LOOP


def circ_add(buf, sig, at):
    idx = (at + np.arange(len(sig))) % len(buf)
    np.add.at(buf, idx, sig)


def bed_wind(n, lo, hi, depth=0.6, cycles=3):
    w = bandpass(RNG.standard_normal(n), lo, hi)
    return w * (1 - depth / 2 + depth / 2 * lfo(cycles, n, RNG.uniform(0, TAU)))


def stereo(make):
    return np.stack([make(), make()])


def amb_forest():
    n = int(LOOP * SR)

    def ch():
        leaves = bed_wind(n, 400, 2600, 0.7, 2) * 0.5
        # Insectes : une stridulation aiguë qui pulse par bouffées.
        crick = bandpass(RNG.standard_normal(n), 4300, 5200) * (0.5 + 0.5 * np.sign(lfo(LOOP * 22, n))) * (0.5 + 0.5 * lfo(5, n, RNG.uniform(0, TAU))) * 0.35
        return leaves + crick

    return stereo(ch)


def amb_swamp():
    n = int(LOOP * SR)

    def ch():
        rain = highpass(RNG.standard_normal(n), 2500) * 0.35
        drops = np.zeros(n)
        g = int(0.03 * SR)
        for _ in range(int(LOOP * 140)):
            f = RNG.uniform(1200, 4200)
            d = np.sin(TAU * f * t_(0.03) * (1 + 2 * t_(0.03))) * expd(t_(0.03), 0.006) * RNG.uniform(0.1, 0.6)
            circ_add(drops, d[:g], int(RNG.integers(0, n)))
        hum = lowpass(RNG.standard_normal(n), 300) * 0.4
        return rain * (0.85 + 0.15 * lfo(2, n)) + drops * 0.8 + hum

    return stereo(ch)


def amb_ruins():
    n = int(LOOP * SR)

    def ch():
        wind = bed_wind(n, 200, 1400, 0.8, 2) * 0.6
        # Le vent siffle entre les pierres : une bande étroite qui ondule.
        whistle = np.zeros(n)
        seg = int(SR * 0.5)
        for i in range(0, n, seg // 2):
            f = 620 + 180 * np.sin(TAU * 3 * i / n)
            part = bandpass(RNG.standard_normal(seg), f * 0.97, f * 1.03) * np.hanning(seg)
            circ_add(whistle, part, i)
        return wind + whistle * 0.8 * (0.5 + 0.5 * lfo(4, n, 1.0))

    return stereo(ch)


def amb_sakura():
    n = int(LOOP * SR)

    def ch():
        breeze = bed_wind(n, 500, 3000, 0.5, 2) * 0.3
        # Un ruisseau : des bulles, des clapotis.
        brook = bandpass(RNG.standard_normal(n), 600, 3500) * 0.18
        bub = np.zeros(n)
        for _ in range(int(LOOP * 60)):
            f = RNG.uniform(350, 1400)
            d = int(0.05 * SR)
            b = np.sin(sweep(f, f * 1.6, t_(0.05), 1)) * expd(t_(0.05), 0.012) * RNG.uniform(0.1, 0.4)
            circ_add(bub, b[:d], int(RNG.integers(0, n)))
        return breeze + brook + bub * 0.6

    return stereo(ch)


def amb_ash():
    n = int(LOOP * SR)

    def ch():
        heat = bed_wind(n, 120, 900, 0.5, 2) * 0.6 + highpass(RNG.standard_normal(n), 3500) * 0.06
        crackle = np.zeros(n)
        g = int(0.02 * SR)
        for _ in range(int(LOOP * 22)):
            c = RNG.standard_normal(g) * expd(t_(0.02), 0.002) * RNG.uniform(0.2, 1)
            circ_add(crackle, c, int(RNG.integers(0, n)))
        return heat + bandpass(crackle, 1500, 7000) * 1.2

    return stereo(ch)


def amb_caves():
    n = int(LOOP * SR)
    t = np.arange(n) / SR

    def ch():
        drone = (np.sin(TAU * loopf(55) * t) * 0.5 + np.sin(TAU * loopf(82.4) * t + 1) * 0.25) * (0.7 + 0.3 * lfo(3, n, RNG.uniform(0, TAU)))
        air = bandpass(RNG.standard_normal(n), 150, 700) * 0.4 * (0.6 + 0.4 * lfo(2, n))
        return lowpass(drone, 300) * 0.5 + air

    return stereo(ch)


def amb_snow():
    n = int(LOOP * SR)

    def ch():
        gust = bed_wind(n, 250, 3000, 0.9, 3) * 0.7
        hiss = highpass(RNG.standard_normal(n), 4500) * 0.12 * (0.6 + 0.4 * lfo(3, n))
        howl = np.zeros(n)
        seg = int(SR * 0.8)
        for i in range(0, n, seg // 2):
            f = 420 + 160 * np.sin(TAU * 2 * i / n + 0.7)
            part = bandpass(RNG.standard_normal(seg), f * 0.96, f * 1.04) * np.hanning(seg)
            circ_add(howl, part, i)
        return gust + hiss + howl * 0.7 * (0.5 + 0.5 * lfo(3, n, 2.0))

    return stereo(ch)


def amb_void():
    n = int(LOOP * SR)
    t = np.arange(n) / SR

    def ch():
        # Mi et fa, à peine désaccordés : ils battent lentement.
        drone = sum(np.sin(TAU * loopf(f) * t + RNG.uniform(0, TAU)) * a for f, a in ((82.41, 0.4), (87.31, 0.3), (164.8, 0.15), (174.6, 0.12), (82.41 * 1.004, 0.3)))
        swell = bandpass(RNG.standard_normal(n), 800, 2500) * 0.15 * (0.5 + 0.5 * lfo(4, n, RNG.uniform(0, TAU))) ** 3
        return drone * 0.6 * (0.8 + 0.2 * lfo(2, n)) + swell

    return stereo(ch)


AMBIENCES = {"forest": amb_forest, "swamp": amb_swamp, "ruins": amb_ruins, "sakura": amb_sakura, "ash": amb_ash, "caves": amb_caves, "snow": amb_snow, "void": amb_void}


# ── Ambiances : bruits ponctuels ─────────────────────────────────────────────


def bird(v):
    """Un oiseau : deux ou trois notes qui glissent vers le haut, un trille."""
    d = 0.9
    out = np.zeros(int(d * SR))
    at = 0.0
    for i in range(2 + v % 2):
        dur = RNG.uniform(0.08, 0.16)
        f0 = RNG.uniform(2400, 3600)
        t = t_(dur)
        note = np.sin(sweep(f0, f0 * RNG.uniform(1.2, 1.6), t, 0.7) + 0.3 * np.sin(TAU * 60 * t)) * np.sin(np.pi * t / dur)
        p = int(at * SR)
        out[p : p + len(note)] += note[: len(out) - p]
        at += dur + RNG.uniform(0.04, 0.12)
    return norm(fade(out), 0.6)


def uguisu():
    """Bouscarle du Japon : une longue note tenue, puis « ho-ke-kyo »."""
    d = 1.6
    out = np.zeros(int(d * SR))
    parts = [(0.0, 0.55, 1300, 1350), (0.62, 0.1, 2300, 2900), (0.76, 0.1, 2600, 2200), (0.9, 0.3, 3100, 2700)]
    for at, dur, f0, f1 in parts:
        t = t_(dur)
        s = np.sin(sweep(f0, f1, t, 1)) * np.sin(np.pi * t / dur) ** 0.6
        p = int(at * SR)
        out[p : p + len(s)] += s
    return norm(fade(out), 0.55)


def frog(v):
    """Une grenouille : des pulsations graves, nasales."""
    d = 0.5
    t = t_(d)
    f = 160 + 30 * v
    tone = sum(np.sin(TAU * f * k * t) / k for k in range(1, 8))
    pulses = (0.5 + 0.5 * np.sign(np.sin(TAU * 26 * t))) * np.sin(np.pi * t / d)
    return norm(fade(lowpass(tone * pulses, 1600)), 0.5)


def thunder():
    d = 3.5
    t = t_(d)
    roll = lowpass(noise(d), 400) * (np.clip(t / 0.4, 0, 1)) * expd(t, 1.0) * (0.6 + 0.4 * np.abs(np.sin(TAU * 1.3 * t)))
    return norm(fade(roll, 0.05, 0.4), 0.7)


def crow(v):
    d = 0.5
    t = t_(d)
    f = 520 + 40 * v
    tone = sum(np.sin(TAU * f * k * t * (1 - 0.1 * t)) / k**0.7 for k in range(1, 10))
    return norm(fade(bandpass(tone, 600, 3500) * np.sin(np.pi * np.clip(t / 0.35, 0, 1)) * (t < 0.35)), 0.5)


def temple_bell():
    d = 4.0
    return norm(fade(metal(196, d, (1.0, 2.0, 2.4, 3.0, 4.2), 1.6, 0.7), 0.002, 0.4), 0.55)


def chimes():
    """Fūrin : trois clochettes de verre que le vent fait tinter."""
    d = 2.2
    out = np.zeros(int(d * SR))
    for i in range(3):
        b = bell(88 + [0, 3, 7, 12][RNG.integers(0, 4)], 1.6, 1.0)
        p = int(RNG.uniform(0, 0.5) * SR)
        out[p : p + len(b)] += b[: len(out) - p]
    return norm(fade(out), 0.5)


def lava():
    d = 0.7
    t = t_(d)
    blub = np.sin(sweep(90, 220, t, 1.2)) * expd(t, 0.15) * np.clip(t / 0.02, 0, 1)
    return norm(fade(lowpass(blub + lowpass(noise(d), 500) * expd(t, 0.1) * 0.5, 900)), 0.6)


def drip(v):
    """Une goutte dans la caverne, et son écho."""
    d = 1.6
    out = np.zeros(int(d * SR))
    f0 = 1200 + 300 * v
    one = np.sin(sweep(f0, f0 * 2.2, t_(0.05), 1)) * expd(t_(0.05), 0.012)
    for k, (at, a) in enumerate(((0, 1), (0.28, 0.4), (0.56, 0.18), (0.84, 0.08))):
        p = int(at * SR)
        out[p : p + len(one)] += lowpass(one, 6000 - 1200 * k) * a
    return norm(fade(out), 0.55)


def shimmer():
    d = 2.0
    out = np.zeros(int(d * SR))
    for i, m in enumerate((88, 95, 91, 100)):
        b = bell(m, 1.2, 0.7)
        p = int(i * 0.09 * SR)
        out[p : p + len(b)] += b[: len(out) - p]
    return norm(fade(out), 0.4)


def avalanche():
    d = 3.0
    t = t_(d)
    return norm(fade(lowpass(noise(d), 300) * np.clip(t / 0.8, 0, 1) * expd(t, 1.2), 0.1, 0.5), 0.6)


def whisper(v):
    """Un murmure sans mots : du bruit passé par des formants qui changent."""
    d = 1.2
    t = t_(d)
    x = noise(d)
    f1 = 600 + 300 * np.sin(TAU * 1.5 * t + v)
    out = np.zeros(len(t))
    seg = int(0.1 * SR)
    for i in range(0, len(t) - seg, seg // 2):
        c = f1[i]
        out[i : i + seg] += bandpass(x[i : i + seg], c * 0.8, c * 1.2) * np.hanning(seg)
    return norm(fade(out * np.sin(np.pi * t / d)), 0.4)


def glitch(v):
    d = 0.35
    t = t_(d)
    sq = np.sign(np.sin(TAU * (180 + 90 * v) * t)) * (RNG.random(len(t)) > 0.3)
    return norm(fade(lowpass(sq, 3000) * expd(t, 0.12)), 0.35)


# ── Signaux d'attaque ────────────────────────────────────────────────────────
# Chaque annonce d'attaque ennemie a son signal, qu'on reconnaît à l'oreille même hors du champ
# de regard (façon Returnal) : frappe au corps à corps (un souffle aspiré), charge ou trait (une
# note qui file vers le haut), frappe au sol (un grondement qui monte), incantation de tir (un
# arpège de célesta), zone d'impact (deux coups de bois), départ d'une mine (une petite bulle).
# Tous courts (0,35 s au plus), ronds, montants, sans aigu qui pique ni saturation ; en mi mineur,
# comme la bande originale. Les gardiens ont les leurs, plus graves, avec un fond dans les basses.
# Chaque signal a son propre tirage : on peut les refaire seuls (--only cue) sans rien changer
# aux autres sons.


def cue_env(t, d, peak=0.8, k=1.6, floor=0.3, tail=0.035):
    """Enveloppe d'annonce : une attaque douce, un son qui enfle jusqu'à `peak` (part de la
    durée), puis retombe vite, sans clic."""
    tp = d * peak
    swell = floor + (1 - floor) * np.clip(t / tp, 0, 1) ** k
    return np.clip(t / 0.012, 0, 1) * swell * np.exp(-np.maximum(0, t - tp) / tail)


def glide(f0, f1, t, curve=1.0, harm=(1.0, 0.3, 0.1)):
    """Note qui glisse de f0 à f1, avec quelques harmoniques douces (presque une sinusoïde)."""
    ph = sweep(f0, f1, t, curve)
    return sum(a * np.sin(ph * (i + 1)) for i, a in enumerate(harm))


def unit(x):
    """Ramène un signal à une puissance unité (pour doser les mélanges)."""
    r = np.sqrt((x**2).mean())
    return x / r if r > 0 else x


def cue_out(x, lp=2800.0):
    """Finition commune : aigus adoucis, ni clic ni crête, et le même niveau ressenti pour tous.
    Le niveau se mesure sur la fenêtre de 50 ms la plus forte, basses atténuées (l'oreille les
    entend moins, un téléphone pas du tout) : −14 dB, crête sous −2 dB."""
    x = fade(lowpass(x, lp, 2), 0.002, 0.02)
    w = int(0.05 * SR)
    e = np.convolve(highpass(x, 200, 1) ** 2, np.ones(w) / w, "valid")
    x = x * (10 ** (-14 / 20) / np.sqrt(e.max()))
    pk = np.abs(x).max()
    return x * min(1.0, 0.8 / pk)


def cue_cone(v, boss=False):
    """Frappe au corps à corps, souffle : une inspiration, un souffle qui monte avec une note
    qui glisse d'une quarte (mi → la)."""
    rng = np.random.default_rng(510 + v + 50 * boss)
    k = 2 / 3 if boss else 1.0
    d = 0.32 if boss else 0.26
    t = t_(d)
    env = cue_env(t, d, 0.82, 1.8, 0.25)
    air = unit(moving_band(rng.standard_normal(len(t)), 420 * k, (1500 + 90 * v) * k, 0.8, 16))
    tone = unit(glide(hz(52) * k, hz(57) * k * (1 + 0.006 * v), t, 0.6, (1.0, 0.35, 0.12)))
    out = air * 0.8 + tone * 0.55
    if boss:
        out += unit(glide(hz(40), hz(45), t, 0.6, (1.0, 0.5))) * 0.6
    return cue_out(out * env, 2200 if boss else 2600)


def cue_line(v, boss=False):
    """Charge, trait, piqué, tir tendu : une note claire qui file vers le haut (si → mi, une
    octave et une quarte), un léger souffle de vitesse qui la suit."""
    rng = np.random.default_rng(520 + v + 50 * boss)
    k = 2 / 3 if boss else 1.0
    d = 0.28 if boss else 0.22
    t = t_(d)
    env = cue_env(t, d, 0.85, 1.0, 0.5, 0.03)
    f0, f1 = hz(59) * k, hz(76) * k
    tone = unit(glide(f0, f1, t, 0.85 + 0.15 * v, (1.0, 0.25, 0.08)))
    air = unit(moving_band(rng.standard_normal(len(t)), f0 * 2, f1 * 2, 0.5, 16))
    out = tone * 0.8 + air * 0.18
    if boss:
        out += unit(glide(f0 / 2, f1 / 2, t, 0.85, (1.0, 0.4))) * 0.45 + np.sin(TAU * hz(40) * t) * 0.35 * np.sqrt(np.clip(t / d, 0, 1))
    return cue_out(out * env, 2400 if boss else 2800)


def cue_circle(v, boss=False):
    """Frappe au sol, explosion, surgissement : un grondement de terre qui monte d'une quinte
    (mi → si), grenu, avec assez d'harmoniques pour s'entendre sur un petit haut-parleur."""
    rng = np.random.default_rng(530 + v + 50 * boss)
    d = 0.32 if boss else 0.3
    t = t_(d)
    env = cue_env(t, d, 0.8, 1.4, 0.25, 0.04)
    f0 = hz(40) * (1 + 0.01 * v)
    body = unit(glide(f0, f0 * 1.5, t, 0.7, (1.0, 0.8, 0.5, 0.35, 0.22, 0.12)))
    grit = 0.65 + 0.35 * np.sin(TAU * ((11 if boss else 15) + 2 * v) * t)
    rumble = unit(lowpass(rng.standard_normal(len(t)), 420 if boss else 520)) * grit
    out = body * 0.7 + rumble * 0.6
    if boss:
        # Une octave plus bas, la terre entière qui gronde.
        out += unit(glide(f0 / 2, f0 * 0.75, t, 0.7, (1.0, 0.7, 0.4, 0.25))) * 0.8
    return cue_out(out * env, 1300 if boss else 1600)


def celesta(f, n, at=0.0, tau=0.12, index=1.4):
    """Une note de célesta : modulation de fréquence au rapport 1, qui s'adoucit vite."""
    t = np.arange(n) / SR - at
    on = t >= 0
    tt = np.maximum(t, 0)
    idx = index * np.exp(-tt / 0.05)
    sig = np.sin(TAU * f * tt + idx * np.sin(TAU * f * tt)) * np.exp(-tt / tau) * np.clip(tt / 0.004, 0, 1)
    return sig * on


def cue_charge(v, boss=False):
    """Incantation de tir (tireurs, mortiers, orbites, invocateurs) : un arpège de célesta qui
    monte (mi, sol, si) sur un chatoiement qui enfle."""
    rng = np.random.default_rng(540 + v + 50 * boss)
    d = 0.33 if boss else 0.3
    t = t_(d)
    n = len(t)
    base = 52 if boss else 64
    gap = 0.055 - 0.006 * v
    notes = sum(celesta(hz(base + m), n, i * gap, 0.13, 1.2 + 0.2 * v) * (0.8 + 0.1 * i) for i, m in enumerate((0, 3, 7)))
    shimmer = unit(bandpass(rng.standard_normal(n), 900 if boss else 1300, 2400)) * (np.clip(t / (d * 0.8), 0, 1) ** 2)
    pad = np.sin(TAU * hz(base) * t) * np.clip(t / (d * 0.7), 0, 1)
    out = unit(notes) * 0.8 + shimmer * 0.12 + pad * 0.3
    if boss:
        out += np.sin(TAU * hz(40) * t) * 0.45 * np.clip(t / (d * 0.6), 0, 1)
    return cue_out(out * cue_env(t, d, 0.86, 1.0, 0.7, 0.03), 2600 if boss else 3200)


def wood(f, n, at=0.0, tau=0.07):
    """Un coup de lame de marimba : la note, son partiel boisé (×3,9), un appui sourd."""
    t = np.arange(n) / SR - at
    tt = np.maximum(t, 0)
    a = np.clip(tt / 0.003, 0, 1) * (t >= 0)
    bar = np.sin(TAU * f * tt) * np.exp(-tt / tau) + 0.18 * np.sin(TAU * f * 3.93 * tt) * np.exp(-tt / (tau * 0.3))
    thud = np.sin(TAU * np.cumsum(70 + 60 * np.exp(-tt / 0.02)) / SR) * np.exp(-tt / 0.04) * 0.5
    return (bar + thud) * a


def cue_hazard(v, boss=False):
    """Zone d'impact annoncée au sol (tirs en cloche) : deux coups de bois qui montent d'une
    quinte (mi → si), comme une cible qu'on marque."""
    d = 0.26
    n = int(d * SR)
    gap = 0.085 + 0.01 * v
    out = wood(hz(64), n, 0.0) * 0.75 + wood(hz(71), n, gap)
    return cue_out(out, 2400)


def cue_mine(v, boss=False):
    """Une mine part : une petite bulle qui remonte (sol → ré), à peine là."""
    d = 0.11
    t = t_(d)
    tone = glide(hz(67) * (1 + 0.02 * v), hz(74), t, 0.5, (1.0, 0.2)) * np.exp(-t / 0.035) * np.clip(t / 0.004, 0, 1)
    return cue_out(tone, 2400)


# Nom → (fabrique, gardien) ; deux variantes chacun.
CUES = {
    "cue-cone": (cue_cone, False), "cue-line": (cue_line, False), "cue-circle": (cue_circle, False), "cue-charge": (cue_charge, False),
    "cue-hazard": (cue_hazard, False), "cue-mine": (cue_mine, False),
    "cue-boss-cone": (cue_cone, True), "cue-boss-line": (cue_line, True), "cue-boss-circle": (cue_circle, True), "cue-boss-charge": (cue_charge, True),
}


EVENTS = {
    "bird": (bird, 4), "uguisu": (uguisu, 1), "frog": (frog, 3), "thunder": (thunder, 1), "crow": (crow, 2), "templebell": (temple_bell, 1),
    "chimes": (chimes, 2), "lava": (lava, 2), "drip": (drip, 3), "shimmer": (shimmer, 1), "avalanche": (avalanche, 1), "whisper": (whisper, 2), "glitch": (glitch, 2),
}


COMBAT = {
    "slash": (slash, 3), "slash3": (slash_heavy, 2), "thrust": (thrust, 2), "hit": (hit, 4), "crit": (crit, 2), "kill": (kill, 3), "parry": (parry, 2),
    "dash": (dash, 2), "hurt": (hurt, 2), "gun": (gun, 3), "blast": (blast, 2), "throw": (throw, 2), "boom": (boom, 2), "shoot": (shoot, 3), "cut": (cut, 3), "break": (crack, 2),
}
SINGLE = {"reload": reload, "empty": empty, "dodge": dodge, "ult": ult, "shock": shock, "zap": zap, "spawn": spawn, "gong": gong, "taiko": taiko_call, "clear": clear}


def call(f, v):
    try:
        return f(v)
    except TypeError:
        return f()


def main():
    only = None
    if "--only" in sys.argv:
        only = sys.argv[sys.argv.index("--only") + 1]
    made = 0

    def want(name):
        return only is None or name.startswith(only)

    for name, (f, k) in COMBAT.items():
        for v in range(k):
            if want(name):
                save(f"{name}-{v + 1}", call(f, v))
                made += 1
    for name, f in SINGLE.items():
        if want(name):
            save(name, f())
            made += 1
    for name, (f, boss) in CUES.items():
        for v in range(2):
            if want(name):
                save(f"{name}-{v + 1}", f(v, boss))
                made += 1
    for kind in STEPS:
        for v in range(4):
            if want("pas-" + kind):
                save(f"pas-{kind}-{v + 1}", step(kind, v), q=3)
                made += 1
    for name, (f, k) in EVENTS.items():
        for v in range(k):
            if want("evt-" + name):
                save(f"evt-{name}-{v + 1}" if k > 1 else f"evt-{name}", call(f, v), q=3)
                made += 1
    for biome, f in AMBIENCES.items():
        if want("amb-" + biome):
            # Toutes les nappes au même niveau moyen (−24 dB), l'extrême aigu adouci, crêtes bornées.
            x = np.stack([lowpass(c, 9000, 1) for c in f()])
            x *= 10 ** (-24 / 20) / max(np.sqrt((x**2).mean()), 1e-9)
            x = np.tanh(x / 0.8) * 0.8
            save(f"amb-{biome}", x, q=1)
            made += 1
    print(f"{made} sons → {OUT}")


if __name__ == "__main__":
    main()
