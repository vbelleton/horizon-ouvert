import { SOURCES, texteBrut } from './flux'

// Lire un article en entier dans le casque, sans sortir de la VR.
//
// Le serveur ne va chercher que les pages des journaux déjà suivis par le Hub
// (les sites des flux de SOURCES) : jamais une adresse quelconque, pour que
// /api/article ne serve pas de relais vers n'importe quel site.

const TEXTE_MAX = 12000
const PARAGRAPHE_MIN = 60

// Les domaines des journaux suivis, sans « www. » : lemonde.fr, rfi.fr…
export const DOMAINES = [...new Set(SOURCES.map((s) => new URL(s.url).hostname.replace(/^www\./, '')))]

export function adresseAutorisee(brut: string): URL | null {
  let url: URL
  try { url = new URL(brut) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  const hote = url.hostname.toLowerCase()
  return DOMAINES.some((d) => hote === d || hote.endsWith('.' + d)) ? url : null
}

// Les paragraphes du corps de l'article : on prend <article> s'il existe, sinon
// toute la page, on écarte scripts, menus, encadrés et pieds de page, puis on
// garde les <p> assez longs pour être du texte (pas un bouton ni une légende).
export function extraireArticle(html: string): string[] {
  let corps = html
  const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)
  if (article) corps = article[1]!
  corps = corps
    .replace(/<(script|style|noscript|svg|nav|aside|footer|header|figure|form|button)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
  const paragraphes: string[] = []
  let total = 0
  for (const m of corps.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const texte = texteBrut(m[1]!)
    if (texte.length < PARAGRAPHE_MIN) continue
    if (paragraphes.includes(texte)) continue
    if (total + texte.length > TEXTE_MAX) break
    paragraphes.push(texte)
    total += texte.length
  }
  return paragraphes
}
