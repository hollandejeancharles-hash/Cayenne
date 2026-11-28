// Portraits de dialogue en pixel art : les douze humeurs de Cayenne et les neuf gardiens
// (fabriqués par `scripts/portraits.py`), intégrés au bundle comme les planches de sprites.

const files = import.meta.glob('../assets/portraits/**/*.png', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;

export type Mood = 'calm' | 'smile' | 'laugh' | 'surprised' | 'sad' | 'shout' | 'pout' | 'shy' | 'fierce' | 'hurt' | 'yawn' | 'cry';
export const MOODS: Mood[] = ['calm', 'smile', 'laugh', 'surprised', 'sad', 'shout', 'pout', 'shy', 'fierce', 'hurt', 'yawn', 'cry'];

/** Côté d'un portrait, en pixels du dessin. */
export const PORTRAIT = 128;
/** Milieu du visage de Cayenne dans son portrait (entre les yeux et la bouche) : la vignette du
 * HUD est ce portrait, recadré autour de ce point. */
export const FACE = { x: 66, y: 57 };

const URLS: Record<string, string> = {};
const GUARDIANS: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const name = path.split('/').pop()!.replace(/\.\w+$/, '');
  if (path.includes('/gardiens/')) GUARDIANS[name] = url;
  else URLS[name] = url;
}

/** Adresse du portrait pour l'humeur demandée (calme si elle manque). */
export function portraitUrl(mood: Mood): string {
  return URLS[mood] ?? URLS.calm;
}

/** Portrait d'un gardien, par identifiant ; rien s'il n'en a pas. */
export function guardianUrl(id: string): string | null {
  return GUARDIANS[id] ?? null;
}

/** Décode tous les portraits d'avance : les changements d'expression sont alors instantanés. */
export function preloadPortraits(): void {
  for (const url of [...MOODS.map(portraitUrl), ...Object.values(GUARDIANS)]) {
    const img = new Image();
    img.src = url;
    void img.decode?.().catch(() => {});
  }
}
