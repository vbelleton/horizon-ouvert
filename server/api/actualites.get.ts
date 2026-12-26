import { SOURCES, choisir, lireFlux, type Nouvelle, type Rubrique } from '../utils/flux'

// Les nouvelles du Hub : 4 rubriques, jusqu'à 10 titres chacune, relues au plus toutes les
// 10 minutes. Les flux sont lus ici (et non dans le navigateur) parce que les
// sites de presse n'autorisent pas la lecture directe depuis une autre page.

// Le Hub n'en montre que 3 par rubrique, mais il en garde d'autres en réserve
// pour ne jamais remontrer un titre déjà vu.
const EN_RESERVE = 10

const RUBRIQUES: { id: Rubrique; nom: string }[] = [
  { id: 'france', nom: 'France' },
  { id: 'monde', nom: 'Monde' },
  { id: 'comprendre', nom: 'Comprendre' },
  { id: 'regarder', nom: 'À regarder' },
]

async function lire(url: string, nom: string): Promise<Nouvelle[]> {
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': 'HorizonOuvert/0.1 (lecteur de flux personnel)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return []
    return lireFlux(await res.text(), nom)
  } catch {
    // Une source muette ne doit pas faire tomber les autres.
    return []
  }
}

type Journal = {
  misAJour: string
  rubriques: { id: Rubrique; nom: string; nouvelles: Nouvelle[] }[]
}

const journal = defineCachedFunction(async (): Promise<Journal> => {
  const lues = await Promise.all(SOURCES.map(async (s) => ({ s, nouvelles: await lire(s.url, s.nom) })))
  return {
    misAJour: new Date().toISOString(),
    rubriques: RUBRIQUES.map((r) => ({
      ...r,
      nouvelles: choisir(lues.filter((l) => l.s.rubrique === r.id).map((l) => l.nouvelles), EN_RESERVE),
    })),
  }
}, {
  maxAge: 10 * 60, // des nouvelles fraîches, sans interroger les journaux à chaque visite
  name: 'actualites',
  getKey: () => 'hub',
  // Ne garde pas en cache une lecture où toutes les sources étaient muettes.
  validate: (entree) => Boolean(entree.value?.rubriques.some((r) => r.nouvelles.length > 0)),
})

export default defineEventHandler(() => journal())
