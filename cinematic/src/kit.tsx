// Boîte à outils des scènes : décors, sprites en pixels nets, texte qui s'écrit mot à mot, particules.
import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, random, staticFile, useCurrentFrame } from 'remotion';
import bossesIdx from '../../src/assets/atlas/bosses.json';
import bossesPng from '../../src/assets/atlas/bosses.png';
import monstersIdx from '../../src/assets/atlas/monsters.json';
import monstersPng from '../../src/assets/atlas/monsters.png';
import heroIdx from '../public/hero.json';
import { T, outline } from './theme';

type Entry = { x: number; y: number; w: number; h: number; n?: number };

/** Interpolation bornée, avec une courbe douce par défaut. */
export const ease = (f: number, from: [number, number], to: [number, number], curve: (t: number) => number = Easing.inOut(Easing.cubic)): number =>
  interpolate(f, from, to, { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: curve });

export const out = Easing.out(Easing.cubic);
export const back = Easing.out(Easing.back(1.6));

/** Morceau d'une planche de sprites, agrandi sans lissage. */
const Cut: React.FC<{ src: string; sheet: [number, number]; x: number; y: number; w: number; h: number; scale: number; flip?: boolean; style?: React.CSSProperties }> = ({ src, sheet, x, y, w, h, scale, flip, style }) => (
  <div
    style={{
      width: w * scale,
      height: h * scale,
      backgroundImage: `url(${src})`,
      backgroundSize: `${sheet[0] * scale}px ${sheet[1] * scale}px`,
      backgroundPosition: `${-x * scale}px ${-y * scale}px`,
      imageRendering: 'pixelated',
      transform: flip ? 'scaleX(-1)' : undefined,
      ...style,
    }}
  />
);

/** Gardien animé (bande « Idle » ou autre) : `tick` avance d'une image d'animation. */
export const Boss: React.FC<{ skin: string; strip?: string; tick: number; scale: number; flip?: boolean; style?: React.CSSProperties }> = ({ skin, strip = 'Idle', tick, scale, flip, style }) => {
  const e = (bossesIdx as Record<string, Entry>)[`${skin}/${strip}`];
  const n = e.n ?? 1;
  const fw = e.w / n;
  return <Cut src={bossesPng} sheet={[1232, 1788]} x={e.x + (Math.floor(tick) % n) * fw} y={e.y} w={fw} h={e.h} scale={scale} flip={flip} style={style} />;
};

export const bossSize = (skin: string, strip = 'Idle'): [number, number] => {
  const e = (bossesIdx as Record<string, Entry>)[`${skin}/${strip}`];
  return [e.w / (e.n ?? 1), e.h];
};

/** Créature du bestiaire qui marche (0 bas, 1 haut, 2 gauche, 3 droite). */
export const Walker: React.FC<{ name: string; tick: number; dir?: number; scale: number; style?: React.CSSProperties }> = ({ name, tick, dir = 2, scale, style }) => {
  const e = (monstersIdx as Record<string, Entry>)[name];
  return <Cut src={monstersPng} sheet={[512, 512]} x={e.x + dir * 16} y={e.y + (Math.floor(tick) % 4) * 16} w={16} h={16} scale={scale} style={style} />;
};

/** Cayenne en jeu : une image de l'animation demandée. */
export const Hero: React.FC<{ view?: string; anim: string; tick: number; scale: number; flip?: boolean; style?: React.CSSProperties }> = ({ view = 'side', anim, tick, scale, flip, style }) => {
  const e = (heroIdx.frames as Record<string, { row: number; n: number }>)[`${view}/${anim}`];
  const s = heroIdx.size;
  return <Cut src={staticFile('hero.png')} sheet={[512, 3520]} x={(Math.floor(tick) % e.n) * s} y={e.row * s} w={s} h={s} scale={scale} flip={flip} style={style} />;
};

/** Décor plein cadre, avec zoom, glissement et étalonnage. */
export const Plate: React.FC<{ name: string; scale?: number; x?: number; y?: number; bright?: number; sat?: number; gray?: number; blur?: number }> = ({ name, scale = 1, x = 0, y = 0, bright = 1, sat = 1, gray = 0, blur = 0 }) => (
  <AbsoluteFill style={{ overflow: 'hidden' }}>
    <Img
      src={staticFile(`plates/${name}.jpg`)}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        imageRendering: 'pixelated',
        transform: `translate(${x}px, ${y}px) scale(${scale})`,
        filter: `brightness(${bright}) saturate(${sat}) grayscale(${gray})${blur ? ` blur(${blur}px)` : ''}`,
      }}
    />
  </AbsoluteFill>
);

/** Texte qui s'écrit mot à mot ; les passages entre *astérisques* sont mis en valeur. */
export const Words: React.FC<{ text: string; start: number; per?: number; size?: number; color?: string; accent?: string; style?: React.CSSProperties }> = ({ text, start, per = 3, size = 44, color = T.paper, accent = T.gold, style }) => {
  const f = useCurrentFrame();
  let strong = false;
  let k = 0;
  const parts: React.ReactNode[] = [];
  for (const raw of text.split(' ')) {
    let w = raw;
    if (w.startsWith('*')) {
      strong = true;
      w = w.slice(1);
    }
    const closes = w.endsWith('*') || /\*[.,!?…]$/.test(w);
    const word = w.replace('*', '');
    const t = start + k * per;
    const o = ease(f, [t, t + 8], [0, 1], out);
    parts.push(
      <span key={k} style={{ display: 'inline-block', marginRight: '0.28em', opacity: o, transform: `translateY(${(1 - o) * 14}px)`, filter: o < 1 ? `blur(${(1 - o) * 4}px)` : undefined, color: strong ? accent : color }}>
        {word}
      </span>,
    );
    if (closes) strong = false;
    k++;
  }
  return (
    <div style={{ fontFamily: T.ui, fontSize: size, lineHeight: 1.18, letterSpacing: '0.02em', textShadow: outline(3), textAlign: 'center', ...style }}>{parts}</div>
  );
};

/** Bandeau de narration en bas de l'image. */
export const Caption: React.FC<{ children: React.ReactNode; bottom?: number }> = ({ children, bottom = 58 }) => (
  <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', background: 'linear-gradient(180deg, rgba(18,11,28,0) 52%, rgba(18,11,28,0.86) 100%)' }}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center', marginBottom: bottom, maxWidth: 1040 }}>{children}</div>
  </AbsoluteFill>
);

/** Particules qui dérivent (pétales, braises, cendres) : carrés nets, trajectoires fixées par la graine. */
export const Drift: React.FC<{ count: number; seed: string; colors: string[]; vx: number; vy: number; size?: [number, number]; sway?: number; glow?: boolean; opacity?: number }> = ({ count, seed, colors, vx, vy, size = [5, 10], sway = 30, glow, opacity = 1 }) => {
  const f = useCurrentFrame();
  const W = 1280;
  const H = 720;
  return (
    <AbsoluteFill style={{ overflow: 'hidden', opacity }}>
      {Array.from({ length: count }, (_, i) => {
        const r = (k: string) => random(`${seed}-${i}-${k}`);
        const s = Math.round(size[0] + r('s') * (size[1] - size[0]));
        const depth = 0.5 + r('d');
        const x = (((r('x') * (W + 200) + f * vx * depth) % (W + 200)) + (W + 200)) % (W + 200) - 100 + Math.sin(f / 22 + r('p') * 9) * sway;
        const y = (((r('y') * (H + 200) + f * vy * depth) % (H + 200)) + (H + 200)) % (H + 200) - 100;
        const c = colors[Math.floor(r('c') * colors.length)];
        return (
          <div
            key={i}
            style={{ position: 'absolute', left: Math.round(x), top: Math.round(y), width: s, height: s, background: c, opacity: 0.55 + 0.45 * Math.sin(f / 9 + r('o') * 7), boxShadow: glow ? `0 0 ${s * 2.4}px ${s * 0.8}px ${c}` : undefined, transform: `rotate(${Math.round((f * (r('w') - 0.5) * 4) / 45) * 45}deg)` }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

/** Finition commune : trame de points, vignette, fondu d'entrée et de sortie de la scène. */
export const Finish: React.FC<{ length: number; fadeIn?: number; fadeOut?: number; flashIn?: boolean }> = ({ length, fadeIn = 12, fadeOut = 10, flashIn }) => {
  const f = useCurrentFrame();
  const a = fadeIn ? 1 - ease(f, [0, fadeIn], [0, 1], out) : 0;
  const b = fadeOut ? ease(f, [length - fadeOut, length], [0, 1], Easing.in(Easing.cubic)) : 0;
  return (
    <>
      <AbsoluteFill style={{ backgroundImage: 'radial-gradient(rgba(18,11,28,0.55) 1px, transparent 1.4px)', backgroundSize: '4px 4px', opacity: 0.12 }} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 46%, rgba(18,11,28,0) 46%, rgba(18,11,28,0.72) 100%)' }} />
      <AbsoluteFill style={{ background: flashIn ? '#fff' : T.ink, opacity: a }} />
      <AbsoluteFill style={{ background: T.ink, opacity: b }} />
    </>
  );
};

/** Sceau de chapitre en haut à gauche : un kanji dans un carré piment, un libellé. */
export const Chapter: React.FC<{ kanji: string; label: string; start?: number }> = ({ kanji, label, start = 6 }) => {
  const f = useCurrentFrame();
  const o = ease(f, [start, start + 12], [0, 1], back);
  return (
    <div style={{ position: 'absolute', left: 56, top: 46, display: 'flex', alignItems: 'center', gap: 16, opacity: Math.min(1, o * 1.4), transform: `translateX(${(1 - o) * -30}px)` }}>
      <div style={{ width: 54, height: 54, background: T.piment, color: T.paper, fontFamily: T.jp, fontSize: 36, display: 'grid', placeItems: 'center', transform: 'rotate(-6deg)', boxShadow: `0 0 0 3px ${T.ink}, 0 0 0 5px ${T.gold}, 0 0 0 8px ${T.ink}` }}>{kanji}</div>
      <div style={{ fontFamily: T.ui, fontSize: 26, letterSpacing: '0.34em', textTransform: 'uppercase', color: T.gold, textShadow: outline(2) }}>{label}</div>
    </div>
  );
};

/** Grand titre en capitales, à la manière du logo : lettres crème, ombre piment, cerne d'encre. */
export const Title: React.FC<{ children: React.ReactNode; size: number; color?: string; shade?: string; style?: React.CSSProperties }> = ({ children, size, color = T.paper, shade = T.piment, style }) => {
  const u = size / 100;
  return (
    <div
      style={{
        fontFamily: T.display,
        fontSize: size,
        lineHeight: 0.92,
        letterSpacing: '0.05em',
        textTransform: 'uppercase',
        color,
        textShadow: `0 ${4.5 * u}px 0 ${shade}, 0 ${9 * u}px 0 ${T.pimentDeep}, 0 ${14 * u}px 0 ${T.ink}, ${3.5 * u}px 0 0 ${T.ink}, ${-3.5 * u}px 0 0 ${T.ink}, 0 ${-3.5 * u}px 0 ${T.ink}, ${3.5 * u}px ${14 * u}px 0 ${T.ink}, ${-3.5 * u}px ${14 * u}px 0 ${T.ink}`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};
