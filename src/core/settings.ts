// Réglages du joueur : volumes, secousses, arrêts sur impact, aide à la visée, vibrations de la
// manette, chiffres de dégâts. Gardés dans le navigateur d'une partie à l'autre.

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
  /** Densité des projectiles ennemis : 0,7 douce, 1 normale, 1,3 intense. */
  density: number;
}

const KEY = 'cayenne.settings.v1';

export const DEFAULTS: Settings = { music: 0.8, sfx: 0.9, ambience: 0.8, shake: 1, hitstop: true, aim: true, rumble: 1, numbers: true, density: 1 };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* stockage indisponible : réglages par défaut */
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible : les réglages valent pour cette session */
  }
}
