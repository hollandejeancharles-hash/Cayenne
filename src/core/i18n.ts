// Langue du jeu : français ou anglais. Elle est fixée au chargement de la page (réglage enregistré,
// sinon « ?lang=en » dans l'adresse, sinon la langue du navigateur) ; en changer recharge le jeu.
// Chaque texte affiché passe par T('français', 'English') : les deux versions restent côte à côte.

export type Lang = 'fr' | 'en';

function detect(): Lang {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'fr' || q === 'en') return q;
  } catch {
    /* pas d'adresse lisible */
  }
  try {
    const raw = localStorage.getItem('cayenne.settings.v1');
    const l = raw ? (JSON.parse(raw) as { lang?: string }).lang : undefined;
    if (l === 'fr' || l === 'en') return l;
  } catch {
    /* stockage indisponible */
  }
  const nav = typeof navigator !== 'undefined' ? (navigator.languages?.[0] ?? navigator.language ?? '') : '';
  return nav && !nav.toLowerCase().startsWith('fr') ? 'en' : 'fr';
}

export const LANG: Lang = detect();

/** Le texte dans la langue du jeu. */
export const T = (fr: string, en: string): string => (LANG === 'en' ? en : fr);

/** Passe le jeu dans l'autre langue : le réglage est déjà enregistré, on recharge la page (en
 * corrigeant « ?lang= » s'il est dans l'adresse, sinon il l'emporterait). */
export function reloadIn(lang: Lang): void {
  try {
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', lang);
      location.replace(url.toString());
      return;
    }
  } catch {
    /* adresse illisible : simple rechargement */
  }
  location.reload();
}
