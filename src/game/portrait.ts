// Portraits de Cayenne pour les dialogues : douze illustrations, une par humeur
// (découpées par `scripts/portraits.py`), intégrées au bundle comme les planches de sprites.

const files = import.meta.glob('../assets/portraits/*.webp', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;

export type Mood = 'calm' | 'smile' | 'laugh' | 'surprised' | 'sad' | 'shout' | 'pout' | 'shy' | 'fierce' | 'hurt' | 'yawn' | 'cry';
export const MOODS: Mood[] = ['calm', 'smile', 'laugh', 'surprised', 'sad', 'shout', 'pout', 'shy', 'fierce', 'hurt', 'yawn', 'cry'];

const URLS = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.\w+$/, ''), url])) as Record<Mood, string>;

/** Adresse de l'illustration pour l'humeur demandée (calme si elle manque). */
export function portraitUrl(mood: Mood): string {
  return URLS[mood] ?? URLS.calm;
}

/** Décode toutes les illustrations d'avance : les changements d'expression sont alors instantanés. */
export function preloadPortraits(): void {
  for (const m of MOODS) {
    const img = new Image();
    img.src = portraitUrl(m);
    void img.decode?.().catch(() => {});
  }
}
