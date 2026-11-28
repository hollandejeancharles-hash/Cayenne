// Cinématique d'ouverture de Cayenne : sept scènes enchaînées, environ une minute.
//  1. Le Jardin        2. Les neuf gardiens   3. La Fadeur        4. La graine
//  5. Cayenne          6. Une lame, deux pistolets                7. Le serment et le titre
import React from 'react';
import { AbsoluteFill, Easing, Img, Sequence, random, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import calm from '../../src/assets/portraits/calm.webp';
import fierce from '../../src/assets/portraits/fierce.webp';
import laugh from '../../src/assets/portraits/laugh.webp';
import shout from '../../src/assets/portraits/shout.webp';
import smile from '../../src/assets/portraits/smile.webp';
import { Boss, Caption, Chapter, Drift, Finish, Hero, Plate, Title, Walker, Words, back, bossSize, ease, out } from './kit';
import { T, loadFonts, outline } from './theme';

loadFonts();

export const FPS = 30;
/** Durée de chaque scène, en images. */
export const SCENES = { garden: 210, guardians: 240, fadeur: 270, seed: 180, reveal: 270, arms: 270, oath: 240 };
export const TOTAL = Object.values(SCENES).reduce((a, b) => a + b, 0);

const SEIGAIHA =
  'radial-gradient(circle at 50% 100%, transparent 9px, rgba(255,255,255,0.045) 9px, rgba(255,255,255,0.045) 10px, transparent 10px) 0 0 / 20px 10px, radial-gradient(circle at 50% 100%, transparent 9px, rgba(255,255,255,0.045) 9px, rgba(255,255,255,0.045) 10px, transparent 10px) 10px 5px / 20px 10px';

// ── 1. Le Jardin des Mille Épices ───────────────────────────────────────────

const Garden: React.FC = () => {
  const f = useCurrentFrame();
  const L = SCENES.garden;
  return (
    <AbsoluteFill style={{ background: T.ink }}>
      <Plate name="garden" scale={ease(f, [0, L], [1.14, 1.34])} x={ease(f, [0, L], [-40, 36])} y={ease(f, [0, L], [10, -14])} bright={1.75} sat={1.3} />
      {/* Lumière chaude du matin, rayons qui tournent lentement */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 22% 0%, rgba(255,214,150,0.5), rgba(255,160,190,0.16) 45%, transparent 72%)', mixBlendMode: 'screen' }} />
      <AbsoluteFill style={{ background: `conic-gradient(from ${200 + f * 0.12}deg at 18% -12%, transparent 0deg, rgba(255,236,190,0.16) 6deg, transparent 13deg, rgba(255,236,190,0.11) 21deg, transparent 30deg, rgba(255,236,190,0.14) 41deg, transparent 52deg)`, mixBlendMode: 'screen' }} />
      {/* Les épices : des lueurs qui montent du sol */}
      <Drift count={18} seed="epices" colors={[T.gold, '#ff7a5a', T.jadeSoft, '#ffb0d0']} vx={0.25} vy={-0.9} size={[4, 7]} sway={18} glow />
      <Drift count={46} seed="petales" colors={['#ffb0d0', '#ff8fb8', '#ffd6e6']} vx={1.5} vy={1.1} size={[5, 10]} sway={34} />
      <Chapter kanji="序" label="Prologue" />
      <div style={{ position: 'absolute', right: 58, top: 50, writingMode: 'vertical-rl', fontFamily: T.jp, fontSize: 30, letterSpacing: '0.3em', color: T.paper, opacity: 0.8 * ease(f, [20, 50], [0, 1]), textShadow: outline(2) }}>千の香辛料の庭</div>
      <Caption>
        <Words text="Jadis, le *Jardin des Mille Épices* parfumait le monde." start={26} />
        <Words text="Chaque épice y gardait une saveur… et un *pouvoir*." start={104} size={38} color="#e9dcc8" />
      </Caption>
      <Finish length={L} fadeIn={24} />
    </AbsoluteFill>
  );
};

// ── 2. Les neuf gardiens ────────────────────────────────────────────────────

const GUARDIANS: [string, string, string, string][] = [
  ['GiantSlime', 'Roi Gelée', 'Forêt de Jade', 'le poivre vert'],
  ['GiantFrog', 'Crapaud Géant', 'Marais des Kappa', 'le wasabi'],
  ['GiantRedSamurai', 'Shogun Écarlate', 'Ruines Écarlates', 'le safran'],
  ['GiantRacoon', 'Grand Tanuki', 'Jardin des Cerisiers', 'le gingembre'],
  ['GiantFlam', 'Grand Brasier', 'Désert de Cendre', 'le piment'],
  ['DemonCyclop', 'Cyclope Démon', 'Cavernes de Cristal', 'le sel'],
  ['GiantSpirit', 'Esprit des Neiges', 'Pics Enneigés', 'la menthe'],
  ['TenguRed', 'Grand Tengu', 'Néant Épicé', 'le sanshō'],
  ['GiantBamboo', 'Bambou Ancestral', 'Forêt profonde', 'la sève'],
];

const CARD_W = 224;
const CARD_H = 232;

/** Position de la carte `i` : cinq en haut, quatre en bas, en quinconce. */
const cardPos = (i: number): [number, number] => {
  const top = i < 5;
  const col = top ? i : i - 5;
  const rowW = (top ? 5 : 4) * CARD_W + (top ? 4 : 3) * 18;
  return [640 - rowW / 2 + col * (CARD_W + 18), top ? 86 : 86 + CARD_H + 20];
};

/** Carte d'un gardien. `drain` (0 → 1) : la Fadeur lui retire sa couleur et le dresse contre nous. */
const GuardianCard: React.FC<{ i: number; enter: number; drain?: number }> = ({ i, enter, drain = 0 }) => {
  const f = useCurrentFrame();
  const [skin, name, land, spice] = GUARDIANS[i];
  const [x, y] = cardPos(i);
  const [sw, sh] = bossSize(skin);
  const scale = sh <= 52 && sw <= 70 ? 3 : 2; // agrandissement entier : les pixels restent carrés
  const shake = drain > 0 && drain < 1 ? Math.sin(f * 2.3 + i) * 5 * Math.sin(drain * Math.PI) : 0;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: CARD_W,
        height: CARD_H,
        opacity: Math.min(1, enter * 1.6),
        transform: `perspective(900px) translate(${shake}px, ${(1 - enter) * 70}px) rotateY(${(1 - enter) * 70}deg) rotate(${((i % 3) - 1) * 1.2 + drain * ((i % 2) * 2 - 1) * 2.5}deg)`,
        filter: `grayscale(${drain}) brightness(${1 - drain * 0.32}) contrast(${1 + drain * 0.2})`,
      }}
    >
      <div style={{ position: 'absolute', inset: 0, background: `${SEIGAIHA}, linear-gradient(#2b1f47, #170f2a)`, boxShadow: `0 0 0 3px ${T.ink}, 0 0 0 5px ${drain > 0.5 ? '#6a6478' : T.gold}, 0 0 0 8px ${T.ink}, 0 12px 0 6px rgba(8,4,14,0.5)` }} />
      {/* halo derrière le gardien : doré tant qu'il veille, rouge une fois corrompu */}
      <div style={{ position: 'absolute', left: 22, right: 22, top: 14, height: 150, background: `radial-gradient(ellipse at 50% 62%, ${drain > 0.5 ? 'rgba(232,51,74,0.5)' : 'rgba(255,200,87,0.3)'}, transparent 68%)` }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 9, textAlign: 'center', fontFamily: T.ui, fontSize: 15, letterSpacing: '0.16em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: T.mist }}>{land}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 22, height: 150, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
        <Boss skin={skin} tick={(f + i * 7) / 5} scale={scale} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 30, textAlign: 'center', fontFamily: T.display, fontSize: 25, letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: T.paper, textShadow: `0 2px 0 ${T.piment}, 0 4px 0 ${T.ink}` }}>{name}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 9, textAlign: 'center', fontFamily: T.ui, fontSize: 18, letterSpacing: '0.1em', whiteSpace: 'nowrap', color: drain > 0.5 ? T.mist : T.gold }}>{spice}</div>
    </div>
  );
};

const Guardians: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = SCENES.guardians;
  return (
    <AbsoluteFill style={{ background: T.ink }}>
      <Plate name="forest" scale={ease(f, [0, L], [1.3, 1.16])} bright={0.9} sat={1.1} blur={5} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(29,20,48,0.72), rgba(18,11,28,0.9))' }} />
      <Drift count={22} seed="lucioles" colors={[T.gold, '#d4ff8a']} vx={0.2} vy={-0.3} size={[3, 5]} sway={26} glow opacity={0.8} />
      {GUARDIANS.map((_, i) => (
        <GuardianCard key={i} i={i} enter={spring({ frame: f - 14 - i * 9, fps, config: { damping: 13, mass: 0.7 } })} />
      ))}
      {/* reflet doré qui balaie les cartes une fois toutes posées */}
      <AbsoluteFill style={{ background: `linear-gradient(105deg, transparent ${ease(f, [120, 165], [-30, 110], Easing.linear) - 9}%, rgba(255,236,190,0.22) ${ease(f, [120, 165], [-30, 110], Easing.linear)}%, transparent ${ease(f, [120, 165], [-30, 110], Easing.linear) + 9}%)`, mixBlendMode: 'screen' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 22 }}>
        <Words text="Neuf *gardiens* veillaient sur elles." start={6} size={40} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 34 }}>
        <Words text="Un pour chaque *terre*. Un pour chaque *saveur*." start={128} size={36} color="#e9dcc8" />
      </div>
      <Finish length={L} fadeOut={0} />
    </AbsoluteFill>
  );
};

// ── 3. La Fadeur ────────────────────────────────────────────────────────────

const HORDE = ['Skull', 'Slime', 'KappaGreen', 'Spirit', 'BlueBat', 'Snake', 'Eye', 'Flam', 'SpiderRed', 'Larva', 'Beast', 'Mushroom', 'Lizard', 'Octopus', 'Mole', 'Cyclope', 'Reptile', 'Owl'];

const Fadeur: React.FC = () => {
  const f = useCurrentFrame();
  const L = SCENES.fadeur;
  const A = 112; // la brume passe sur les cartes, puis on bascule dans le Néant
  const front = ease(f, [8, 92], [-160, 1440], Easing.inOut(Easing.quad));
  const g = f - A;
  return (
    <AbsoluteFill style={{ background: T.ink }}>
      {f < A + 6 && (
        <AbsoluteFill style={{ transform: `scale(${ease(f, [86, A + 6], [1, 1.5], Easing.in(Easing.cubic))})`, opacity: 1 - ease(f, [A - 8, A + 4], [0, 1]) }}>
          <Plate name="forest" scale={1.16} bright={0.9 - ease(f, [8, 92], [0, 0.4])} sat={1.1} gray={ease(f, [8, 92], [0, 1])} blur={5} />
          <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(29,20,48,0.72), rgba(18,11,28,0.9))' }} />
          {GUARDIANS.map((_, i) => {
            const [x] = cardPos(i);
            return <GuardianCard key={i} i={i} enter={1} drain={ease(front, [x - 40, x + CARD_W + 60], [0, 1], Easing.linear)} />;
          })}
          {/* le front de brume */}
          <div style={{ position: 'absolute', top: -40, bottom: -40, left: front - 330, width: 520, background: 'linear-gradient(90deg, transparent, rgba(196,190,214,0.5) 55%, rgba(236,232,246,0.85) 82%, transparent)', filter: 'blur(26px)' }} />
        </AbsoluteFill>
      )}
      {g >= -6 && (
        <AbsoluteFill style={{ opacity: ease(g, [-6, 8], [0, 1]) }}>
          <Plate name="void" scale={ease(g, [0, L - A], [1.22, 1.38])} x={ease(g, [0, L - A], [40, -40])} bright={1.35} sat={0.5} gray={0.72} />
          <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(18,11,28,0.35) 0%, rgba(18,11,28,0.1) 38%, rgba(214,208,232,0.5) 66%, rgba(150,142,172,0.4) 82%, rgba(18,11,28,0.85) 100%)' }} />
          {/* la horde : trois rangs de silhouettes qui traversent l'image */}
          {[0, 1, 2].map((row) => {
            const sc = 4 + row * 2;
            const speed = 2.2 + row * 1.5;
            const n = 9 - row * 2;
            const gap = 1500 / n;
            return (
              <div key={row} style={{ position: 'absolute', left: 0, right: 0, top: 356 + row * 78, height: 16 * sc }}>
                {Array.from({ length: n + 2 }, (_, i) => {
                  const x = ((((i * gap + random(`h${row}${i}`) * 60 - g * speed) % 1700) + 1700) % 1700) - 200;
                  const name = HORDE[(i * 5 + row * 7) % HORDE.length];
                  const bob = Math.round(Math.sin((g + i * 9) / 5) * 2) * sc * 0.25;
                  return (
                    <div key={i} style={{ position: 'absolute', left: x, top: bob, filter: `brightness(${0.26 - row * 0.11}) saturate(0.4)` }}>
                      <Walker name={name} tick={(g + i * 3) / 5} dir={2} scale={sc} />
                    </div>
                  );
                })}
              </div>
            );
          })}
          <Drift count={34} seed="cendres" colors={['#cfc8de', '#9a92b0', '#ffffff']} vx={-1.8} vy={0.35} size={[3, 6]} sway={14} opacity={0.55} />
          <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 40%, rgba(232,51,74,0.14), transparent 60%)' }} />
          <div style={{ position: 'absolute', left: 0, right: 0, top: 96, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ fontFamily: T.jp, fontSize: 40, letterSpacing: '0.9em', marginRight: '-0.9em', color: T.mist, opacity: ease(g, [10, 30], [0, 1]), textShadow: outline(2) }}>無味</div>
            <Title size={156} color="#e8e4f0" shade="#6a6478" style={{ letterSpacing: `${ease(g, [8, 46], [0.5, 0.1], out)}em`, marginRight: `-${ease(g, [8, 46], [0.5, 0.1], out)}em`, opacity: ease(g, [8, 22], [0, 1]), transform: `scale(${ease(g, [8, 30], [1.25, 1], out)})` }}>La Fadeur</Title>
          </div>
          <Caption bottom={40}>
            <Words text="Une brume *sans goût*, affamée de tout ce qui en a." start={A + 44} size={38} accent="#ff8a9a" />
            <Words text="Elle fit des esprits des *yōkai*, et des gardiens *ses chiens*." start={A + 92} size={34} color="#d9d2ea" accent="#ff8a9a" />
          </Caption>
        </AbsoluteFill>
      )}
      <Finish length={L} fadeIn={0} fadeOut={16} />
    </AbsoluteFill>
  );
};

// ── 4. La graine ────────────────────────────────────────────────────────────

const Seed: React.FC = () => {
  const f = useCurrentFrame();
  const L = SCENES.seed;
  const beat = 34; // un battement de cœur
  const crack = ease(f, [L - 26, L - 4], [0, 1], Easing.in(Easing.quad));
  return (
    <AbsoluteFill style={{ background: '#0a0612' }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 46%, rgba(232,51,74,${0.1 + 0.07 * Math.sin((f / beat) * Math.PI * 2) + crack * 0.5}), transparent ${24 + crack * 50}%)` }} />
      {/* ondes du battement */}
      {[0, 1, 2, 3].map((k) => {
        const t = ((f - k * beat) % (beat * 4)) / (beat * 2.4);
        if (f < k * beat || t < 0 || t > 1) return null;
        const r = 20 + t * 300;
        return <div key={k} style={{ position: 'absolute', left: 640 - r, top: 330 - r, width: r * 2, height: r * 2, borderRadius: '50%', border: `3px solid rgba(255,138,60,${(1 - t) * 0.5})` }} />;
      })}
      {/* la graine : un losange de braise qui palpite, puis se fend */}
      <div style={{ position: 'absolute', left: 640 - 13, top: 330 - 13, width: 26, height: 26, background: '#ffe6a0', transform: `rotate(45deg) scale(${1 + 0.16 * Math.sin((f / beat) * Math.PI * 2) + crack * 1.6})`, boxShadow: `0 0 0 5px #ff8a3c, 0 0 0 10px ${T.piment}, 0 0 ${50 + crack * 220}px ${16 + crack * 130}px rgba(255,138,60,0.75)` }} />
      <Drift count={22} seed="braises" colors={['#ff8a3c', T.gold, T.piment]} vx={0.1} vy={-1.2} size={[3, 6]} sway={16} glow opacity={ease(f, [10, 60], [0, 0.9])} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 470, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <Words text="Du Jardin, il ne resta qu’une graine." start={16} size={42} />
        <div style={{ opacity: ease(f, [84, 96], [0, 1]), transform: `scale(${ease(f, [84, 100], [1.5, 1], back)})` }}>
          <Title size={86} color="#ffd9de">Un piment.</Title>
        </div>
      </div>
      <AbsoluteFill style={{ background: '#fff', opacity: ease(f, [L - 9, L - 1], [0, 1], Easing.in(Easing.cubic)) }} />
      <Finish length={L} fadeIn={14} fadeOut={0} />
    </AbsoluteFill>
  );
};

// ── 5. Cayenne ──────────────────────────────────────────────────────────────

/** Faisceaux qui rayonnent depuis un point : lignes de concentration de manga. */
const Burst: React.FC<{ x: number; y: number; color: string; spin?: number; opacity?: number }> = ({ x, y, color, spin = 0, opacity = 1 }) => (
  <AbsoluteFill style={{ opacity, background: `repeating-conic-gradient(from ${spin}deg at ${x}% ${y}%, ${color} 0deg 2.2deg, transparent 2.2deg 7deg, ${color} 7deg 8deg, transparent 8deg 13deg)`, WebkitMaskImage: `radial-gradient(circle at ${x}% ${y}%, transparent 22%, #000 62%)`, maskImage: `radial-gradient(circle at ${x}% ${y}%, transparent 22%, #000 62%)` }} />
);

const Reveal: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = SCENES.reveal;
  const rise = spring({ frame: f - 4, fps, config: { damping: 15, mass: 0.9 } });
  const mood = f < 128 ? calm : f < 196 ? fierce : smile;
  const hit = Math.max(0, 1 - Math.abs(f - 128) / 7, 1 - Math.abs(f - 196) / 6); // changement d'expression : coup de zoom
  const name = spring({ frame: f - 34, fps, config: { damping: 11, mass: 0.6 } });
  const slam = Math.max(0, 1 - Math.abs(f - 40) / 9); // le nom s'écrase : l'image tremble
  return (
    <AbsoluteFill style={{ background: T.ink, transform: `translate(${slam * (random(`sx${f}`) - 0.5) * 22}px, ${slam * (random(`sy${f}`) - 0.5) * 16}px) scale(${1 + hit * 0.035 + slam * 0.02})` }}>
      <Plate name="ash" scale={ease(f, [0, L], [1.3, 1.16])} x={ease(f, [0, L], [-30, 20])} bright={1.5} sat={1.25} blur={3} />
      <AbsoluteFill style={{ background: 'linear-gradient(105deg, rgba(18,11,28,0.88) 0%, rgba(18,11,28,0.5) 46%, rgba(232,51,74,0.16) 100%)' }} />
      <Burst x={70} y={46} color="rgba(255,236,190,0.13)" spin={f * 0.25} opacity={ease(f, [0, 20], [1, 0.75])} />
      {/* soleil piment derrière lui */}
      <div style={{ position: 'absolute', left: 896 - 250 * rise, top: 330 - 250 * rise, width: 500 * rise, height: 500 * rise, borderRadius: '50%', background: `radial-gradient(circle, #ff5a6e 0%, ${T.piment} 55%, ${T.pimentDeep} 100%)`, boxShadow: `0 0 0 8px ${T.ink}, 0 0 0 12px ${T.gold}, 0 0 120px 30px rgba(232,51,74,0.55)` }} />
      <Drift count={30} seed="etincelles" colors={[T.gold, '#ff8a3c', '#ffe6a0']} vx={0.5} vy={-1.6} size={[3, 7]} sway={20} glow />
      {/* le buste : il surgit du bas de l'image */}
      <Img src={mood} style={{ position: 'absolute', left: 540, top: 4 + (1 - rise) * 520, width: 760, height: 760, filter: `drop-shadow(0 0 0 ${T.ink}) drop-shadow(-14px 10px 0 rgba(18,11,28,0.55)) brightness(${1 + hit * 0.5})` }} />
      <AbsoluteFill style={{ background: '#fff', opacity: hit * 0.3 }} />
      {/* le nom */}
      <div style={{ position: 'absolute', left: 70, top: 196, opacity: Math.min(1, name * 1.5), transform: `translateX(${(1 - name) * -220}px)` }}>
        <div style={{ fontFamily: T.jp, fontSize: 46, letterSpacing: '0.7em', color: T.jadeSoft, textShadow: outline(3), marginBottom: 6 }}>カイエン</div>
        <Title size={168}>Cayenne</Title>
        <div style={{ width: `${ease(f, [50, 80], [0, 100], out)}%`, height: 6, marginTop: 34, background: T.gold, boxShadow: `0 0 0 3px ${T.ink}` }} />
      </div>
      <div style={{ position: 'absolute', left: 74, top: 470, width: 560 }}>
        <Words text="Il en naquit un garçon *aux yeux de braise*." start={72} size={36} style={{ textAlign: 'left' }} />
        <Words text="*Le dernier piment.*" start={146} size={46} accent="#ff8a9a" style={{ textAlign: 'left', marginTop: 12 }} />
      </div>
      {/* volet d'encre qui balaie l'image vers la scène suivante */}
      <div style={{ position: 'absolute', top: -60, bottom: -60, left: ease(f, [L - 14, L - 1], [-1900, -220], Easing.in(Easing.quad)), width: 1800, background: T.ink, transform: 'skewX(-18deg)', boxShadow: `40px 0 0 ${T.piment}, 70px 0 0 ${T.gold}` }} />
      <Finish length={L} fadeIn={10} flashIn fadeOut={0} />
    </AbsoluteFill>
  );
};

// ── 6. Une lame, deux pistolets ─────────────────────────────────────────────

const Panel: React.FC<{ i: number; start: number; color: string; children: React.ReactNode; label: string; kanji: string }> = ({ i, start, color, children, label, kanji }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: f - start, fps, config: { damping: 14, mass: 0.6 } });
  const w = 400;
  const x = 44 + i * (w + 18);
  return (
    <div style={{ position: 'absolute', left: x, top: 62 + (i % 2 ? 26 : 0), width: w, height: 540, opacity: Math.min(1, p * 2), transform: `translateY(${(1 - p) * (i % 2 ? 260 : -260)}px) skewX(-7deg)`, overflow: 'hidden', background: color, boxShadow: `0 0 0 5px ${T.ink}, 0 0 0 8px ${T.paper}, 0 0 0 12px ${T.ink}` }}>
      <div style={{ position: 'absolute', inset: -40, transform: 'skewX(7deg)' }}>{children}</div>
      <div style={{ position: 'absolute', left: 18, top: 8, fontFamily: T.jp, fontSize: 64, color: T.paper, opacity: 0.9, textShadow: outline(3), transform: 'skewX(7deg)' }}>{kanji}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '14px 10px 16px', background: T.ink, textAlign: 'center', fontFamily: T.display, fontSize: 40, letterSpacing: '0.08em', textTransform: 'uppercase', color: T.paper }}>
        <span style={{ display: 'inline-block', transform: 'skewX(7deg)' }}>{label}</span>
      </div>
    </div>
  );
};

/** Lignes de vitesse horizontales qui défilent. */
const Streaks: React.FC<{ seed: string; color: string; speed: number; count?: number }> = ({ seed, color, speed, count = 22 }) => {
  const f = useCurrentFrame();
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const r = (k: string) => random(`${seed}${i}${k}`);
        const w = 70 + r('w') * 220;
        const x = ((((r('x') * 900 + f * speed * (0.6 + r('v'))) % 900) + 900) % 900) - 200;
        return <div key={i} style={{ position: 'absolute', left: x, top: r('y') * 620, width: w, height: r('h') < 0.3 ? 5 : 3, background: color, opacity: 0.35 + r('o') * 0.5 }} />;
      })}
    </>
  );
};

const Arms: React.FC = () => {
  const f = useCurrentFrame();
  const L = SCENES.arms;
  const a = 10; // la lame
  const b = 70; // les pistolets
  const c = 130; // la faim
  const slashT = f < a + 8 ? -1 : ((f - a - 8) % 44) / 3; // le coup lourd, repris en boucle
  return (
    <AbsoluteFill style={{ background: T.ink }}>
      <AbsoluteFill style={{ background: `${SEIGAIHA}, linear-gradient(160deg, #2b1f47, #120b1c)` }} />
      <Burst x={50} y={50} color="rgba(255,255,255,0.035)" spin={-f * 0.2} />
      <Panel i={0} start={a} color={`linear-gradient(180deg, #8f1630, ${T.piment})`} label="Une lame." kanji="刃">
        <Streaks seed="lame" color="rgba(255,220,225,0.5)" speed={-26} />
        <div style={{ position: 'absolute', left: -66, top: 50 }}>
          {slashT >= 0 && slashT < 8 ? <Hero view="side" anim="heavy" tick={slashT} scale={9} /> : <Hero view="side" anim="idle" tick={f / 9} scale={9} />}
        </div>
        {/* l'arc du coup : un croissant blanc qui se déploie puis s'efface */}
        <div style={{ position: 'absolute', left: 14, top: 146, width: 420, height: 420, borderRadius: '50%', border: '0 solid transparent', borderRightWidth: 30, borderRightColor: '#fff', borderTopWidth: 12, borderTopColor: 'rgba(255,255,255,0.7)', transform: `rotate(${ease(slashT, [1, 5], [-80, 60], out)}deg) scale(${ease(slashT, [1, 5], [0.7, 1.05], out)})`, opacity: ease(slashT, [1, 2], [0, 1]) * (1 - ease(slashT, [5, 9], [0, 1])), filter: 'drop-shadow(0 0 14px #ffb347)' }} />
      </Panel>
      <Panel i={1} start={b} color="linear-gradient(180deg, #b06a1c, #ffb347)" label="Deux pistolets." kanji="銃">
        <Streaks seed="balles" color="rgba(255,246,200,0.95)" speed={44} count={12} />
        <div style={{ position: 'absolute', left: -126, top: 50 }}>
          <Hero view="side" anim="akimbo" tick={Math.max(0, (f - b) / 2)} scale={9} />
        </div>
        {/* éclair de bouche, une image sur quatre */}
        <div style={{ position: 'absolute', left: 246 + (Math.floor((f - b) / 4) % 2) * 18, top: 318 - (Math.floor((f - b) / 4) % 2) * 54, width: 110, height: 110, borderRadius: '50%', background: 'radial-gradient(circle, #fff 0%, #ffe08a 35%, transparent 70%)', opacity: f > b + 6 && Math.floor((f - b) / 2) % 2 === 0 ? 0.95 : 0 }} />
      </Panel>
      <Panel i={2} start={c} color={`linear-gradient(180deg, #17764c, ${T.jade})`} label="Et faim de tout." kanji="辛">
        <Img src={f < c + 46 ? smile : f < c + 92 ? laugh : shout} style={{ position: 'absolute', left: -150, top: 0, width: 760, height: 760, transform: `scale(${1.16 + ease(f, [c, L], [0, 0.1])})`, transformOrigin: '58% 30%', filter: 'drop-shadow(-10px 8px 0 rgba(18,11,28,0.5))' }} />
      </Panel>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 26 }}>
        <Words text="Sa lame et ses *akimbo* reprennent ce que la Fadeur a volé." start={182} size={38} />
      </div>
      <Finish length={L} fadeIn={10} fadeOut={10} />
    </AbsoluteFill>
  );
};

// ── 7. Le serment et le titre ───────────────────────────────────────────────

const Oath: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = SCENES.oath;
  const color = ease(f, [6, 80], [0, 1], out); // la couleur revient
  const logo = spring({ frame: f - 96, fps, config: { damping: 10, mass: 0.7 } });
  const run = (f * 7) % 1700;
  return (
    <AbsoluteFill style={{ background: T.ink }}>
      <Plate name="forest" scale={ease(f, [0, L], [1.36, 1.18])} x={ease(f, [0, L], [30, -30])} bright={1.25 + color * 0.45} sat={0.3 + color} gray={1 - color} />
      {/* l'onde de couleur qui part du centre */}
      <div style={{ position: 'absolute', left: 640 - color * 900, top: 360 - color * 900, width: color * 1800, height: color * 1800, borderRadius: '50%', border: `${10 * (1 - color)}px solid rgba(255,200,87,${0.9 * (1 - color)})` }} />
      <Drift count={26} seed="lucioles2" colors={[T.gold, '#d4ff8a', T.jadeSoft]} vx={0.3} vy={-0.5} size={[3, 6]} sway={28} glow opacity={color} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(18,11,28,0.55), rgba(18,11,28,0.1) 40%, rgba(18,11,28,0.82))' }} />
      {/* Cayenne traverse l'image en courant, poursuivi */}
      <div style={{ position: 'absolute', left: run - 300, top: 398 }}>
        <Hero view="side" anim="run" tick={f / 2.5} scale={5} />
      </div>
      {['Slime', 'BlueBat', 'Larva'].map((n, i) => (
        <div key={n} style={{ position: 'absolute', left: run - 560 - i * 120, top: 548 + (i % 2) * 18 }}>
          <Walker name={n} tick={f / 4 + i} dir={3} scale={5} />
        </div>
      ))}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 70, opacity: 1 - ease(f, [84, 98], [0, 1]) }}>
        <Words text="Une vague vaincue," start={14} size={52} />
        <Words text="*une épice rendue.*" start={34} size={62} style={{ marginTop: 6 }} />
      </div>
      {/* le titre */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 96, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: Math.min(1, logo * 1.6), transform: `scale(${1.5 - 0.5 * logo})` }}>
        <div style={{ fontFamily: T.jp, fontSize: 44, letterSpacing: '0.7em', marginRight: '-0.7em', color: T.jadeSoft, textShadow: outline(3) }}>カイエン</div>
        <div style={{ position: 'relative' }}>
          <Title size={190}>Cayenne</Title>
          <div style={{ position: 'absolute', right: -64, top: -18, width: 62, height: 62, display: 'grid', placeItems: 'center', background: T.piment, color: T.paper, fontFamily: T.jp, fontSize: 42, transform: 'rotate(8deg)', boxShadow: `0 0 0 5px ${T.ink}` }}>辛</div>
        </div>
        <div style={{ marginTop: 44, fontFamily: T.ui, fontSize: 34, letterSpacing: '0.06em', color: T.paper, textShadow: outline(3), opacity: ease(f, [118, 134], [0, 1]) }}>Une épice par victoire.</div>
      </div>
      <AbsoluteFill style={{ background: '#fff', opacity: Math.max(0, 1 - Math.abs(f - 97) / 5) * 0.8 }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 30, textAlign: 'center', fontFamily: T.ui, fontSize: 22, letterSpacing: '0.16em', textTransform: 'uppercase', color: T.mist, textShadow: outline(2), opacity: ease(f, [140, 160], [0, 1]) }}>
        <span style={{ color: T.gold }}>Un jeu de Mothzr</span> · Créatures, décors et musiques : Ninja Adventure (Pixel-boy &amp; AAA)
      </div>
      <Finish length={L} fadeIn={12} fadeOut={22} />
    </AbsoluteFill>
  );
};

// ── Montage ─────────────────────────────────────────────────────────────────

export const Intro: React.FC = () => {
  let at = 0;
  const cut = (len: number, node: React.ReactNode, key: string): React.ReactNode => {
    const from = at;
    at += len;
    return (
      <Sequence key={key} from={from} durationInFrames={len} name={key}>
        {node}
      </Sequence>
    );
  };
  return (
    <AbsoluteFill style={{ background: T.ink }}>
      {cut(SCENES.garden, <Garden />, 'Le Jardin')}
      {cut(SCENES.guardians, <Guardians />, 'Les gardiens')}
      {cut(SCENES.fadeur, <Fadeur />, 'La Fadeur')}
      {cut(SCENES.seed, <Seed />, 'La graine')}
      {cut(SCENES.reveal, <Reveal />, 'Cayenne')}
      {cut(SCENES.arms, <Arms />, 'Une lame, deux pistolets')}
      {cut(SCENES.oath, <Oath />, 'Le serment')}
    </AbsoluteFill>
  );
};
