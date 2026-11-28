import { LANG, type Lang } from './i18n';

// Réglages du joueur : volumes, secousses, arrêts sur impact, aide à la visée, vibrations de la
// manette, chiffres de dégâts, signaux d'attaque. Gardés dans le navigateur d'une partie à l'autre.

export interface Settings {
  /** Volumes de la musique, des effets et des sons d'ambiance, de 0 à 1. */
  music: number;
  sfx: number;
  ambience: number;
  /** Intensité des secousses de l'écran, de 0 à 1. */
  shake: number;
  /** Arrêts sur impact et ralentis : complets, ou réduits pour qui les trouve gênants. */
  hitstop: boolean;
  /** La lame s'oriente vers l'ennemi le mieux placé (souris comprise). */
  aim: boolean;
  /** Intensité des vibrations de la manette, de 0 (aucune) à 1. */
  rumble: number;
  /** Chiffres de dégâts au-dessus des ennemis. */
  numbers: boolean;
  /** Signaux d'attaque : chaque annonce d'attaque ennemie a son petit son, qu'on entend venir. */
  cues: boolean;
  /** Densité des projectiles ennemis : 0,7 douce, 1 normale, 1,3 intense. */
  density: number;
  /** Effets visuels : 2 maximum, 1 équilibrés, 0 légers (sans WebGL). */
  fx: 0 | 1 | 2;
  /** Langue du jeu (en changer recharge la page). */
  lang: Lang;
}

const KEY = 'cayenne.settings.v1';
/** Révision des réglages enregistrés : à la 2, l'ambiance est redescendue à son niveau discret. */
const REV = 2;

/** Les sons d'ambiance restent un fond discret : 12 % par défaut. */
export const DEFAULTS: Settings = { music: 0.8, sfx: 0.9, ambience: 0.12, shake: 1, hitstop: true, aim: true, rumble: 1, numbers: true, cues: true, density: 1, fx: 2, lang: LANG };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const { rev, ...saved } = JSON.parse(raw) as Partial<Settings> & { rev?: number };
      // Réglages d'avant la révision 2 : l'ambiance y valait 80 %, bien trop fort.
      if ((rev ?? 1) < REV) saved.ambience = DEFAULTS.ambience;
      // La langue en vigueur est celle fixée au chargement (adresse, réglage ou navigateur).
      return { ...DEFAULTS, ...saved, lang: LANG };
    }
  } catch {
    /* stockage indisponible : réglages par défaut */
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...s, rev: REV }));
  } catch {
    /* stockage indisponible : les réglages valent pour cette session */
  }
}
