import { TAILLE_MAX, catalogue, vueParId } from '../utils/vues'

// GET /api/vue            → la liste des vues en direct de l'Observatoire
// GET /api/vue?id=terre   → l'image la plus récente de cette vue
export default defineEventHandler(async (event) => {
  const { id } = getQuery(event)
  if (id === undefined) {
    setHeader(event, 'cache-control', 'public, max-age=3600')
    return catalogue()
  }
  const vue = vueParId(id)
  if (!vue) throw createError({ statusCode: 404, statusMessage: 'Vue inconnue' })
  for (const adresse of vue.images) {
    try {
      const res = await fetch(adresse, {
        headers: { 'user-agent': 'HorizonOuvert/0.1 (observatoire personnel)', accept: 'image/*' },
        signal: AbortSignal.timeout(10000),
      })
      const type = res.headers.get('content-type') ?? ''
      if (!res.ok || !type.startsWith('image/')) continue
      const corps = await res.arrayBuffer()
      if (!corps.byteLength || corps.byteLength > TAILLE_MAX) continue
      setHeader(event, 'content-type', type)
      // Les sources se renouvellent toutes les 5 à 10 minutes : inutile de les relire avant.
      setHeader(event, 'cache-control', 'public, max-age=300')
      const date = res.headers.get('last-modified')
      if (date) setHeader(event, 'x-vue-date', new Date(date).toISOString())
      return new Uint8Array(corps)
    } catch {
      // Source muette : on essaie la suivante.
    }
  }
  throw createError({ statusCode: 502, statusMessage: 'Vue indisponible pour l’instant' })
})
