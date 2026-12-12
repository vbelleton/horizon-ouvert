import { adresseAutorisee, extraireArticle } from '../utils/article'

// Le texte d'un article d'un journal suivi par le Hub, pour le lire dans le casque.
// Réponse : { paragraphes: string[] } ; une liste vide si la page n'a rien donné
// (article réservé aux abonnés, page changée…) : le Hub garde alors le texte du flux.

const lireArticle = defineCachedFunction(async (adresse: string): Promise<{ paragraphes: string[] }> => {
  try {
    const res = await fetch(adresse, {
      headers: { 'user-agent': 'HorizonOuvert/0.1 (lecteur personnel)', accept: 'text/html' },
      signal: AbortSignal.timeout(8000),
    })
    // Une redirection vers un autre site n'est pas suivie jusqu'au bout.
    if (!res.ok || !adresseAutorisee(res.url || adresse)) return { paragraphes: [] }
    return { paragraphes: extraireArticle(await res.text()) }
  } catch {
    return { paragraphes: [] }
  }
}, {
  maxAge: 24 * 3600,
  name: 'article',
  getKey: (adresse: string) => adresse,
  validate: (entree) => Boolean(entree.value?.paragraphes.length),
})

export default defineEventHandler((event) => {
  const { url } = getQuery(event)
  const adresse = typeof url === 'string' ? adresseAutorisee(url) : null
  if (!adresse) throw createError({ statusCode: 400, statusMessage: 'Adresse non autorisée' })
  return lireArticle(adresse.toString())
})
