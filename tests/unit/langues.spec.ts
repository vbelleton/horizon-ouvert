import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from '@playwright/test'

// La salle Langues du Hub : on vérifie la planification (pure) et les phrases,
// sans navigateur, en exécutant les deux scripts dans un contexte isolé.
type Carte = { b: number; d: number; n: number }
type Phrase = [string, string]
const contexte: {
  PHRASES_TATOEBA?: { source: string; licence: string; phrases: Phrase[] }
  LANGUES?: {
    INTERVALLES: number[]
    REVUES_MAX: number
    NOUVELLES: number
    id: (s: string) => string
    jour: (d?: Date) => number
    apres: (c: Carte | undefined, juste: boolean, auj: number) => Carte
    sens: (c: Carte | undefined) => string
    composer: (cartes: Record<string, Carte>, phrases: Phrase[], auj: number, nouvelles?: number) => Phrase[]
    bilan: (cartes: Record<string, Carte>, phrases: Phrase[], auj: number) => { vues: number; ancrees: number; dues: number; restantes: number; prochaine: number | null }
  }
  HUB_SALLES?: { portail: { id: string } }[]
} = {}
for (const f of ['langues-phrases.js', 'langues.js']) {
  runInNewContext(readFileSync(new URL(`../../vr/hub/${f}`, import.meta.url), 'utf8'), contexte)
}
const L = contexte.LANGUES!
const { phrases, source, licence } = contexte.PHRASES_TATOEBA!

test('les phrases citent Tatoeba et sa licence, et sont bien formées', () => {
  expect(source).toBe('Tatoeba')
  expect(licence).toBe('CC BY 2.0 FR')
  expect(phrases.length).toBeGreaterThan(400)
  const defauts = phrases.filter(([en, fr]) => !en.trim() || !fr.trim() || /quiconque|qui que ce soit/i.test(fr))
  expect(defauts).toEqual([])
  // Un identifiant par phrase, sans collision.
  expect(new Set(phrases.map(([en]) => L.id(en))).size).toBe(phrases.length)
  expect(contexte.HUB_SALLES!.map((s) => s.portail.id)).toContain('langues')
})

test('le jour est le jour local, même tard le soir en France', () => {
  // 27 novembre, 23 h 30 à Paris = 22 h 30 UTC, et le 28 à 0 h 30 : deux jours différents.
  const soir = L.jour(new Date(2026, 10, 27, 23, 30))
  const nuit = L.jour(new Date(2026, 10, 28, 0, 30))
  const matin = L.jour(new Date(2026, 10, 27, 7, 0))
  expect(nuit - soir).toBe(1)
  expect(soir).toBe(matin)
})

test('une réussite éloigne la phrase, un oubli la ramène à demain', () => {
  const auj = 20000
  let c = L.apres(undefined, true, auj)
  expect(c).toEqual({ b: 1, d: auj + 1, n: 1 })
  expect(L.sens(c)).toBe('comprendre')
  c = L.apres(c, true, auj + 1)
  expect(c.b).toBe(2)
  expect(c.d).toBe(auj + 1 + 3)
  expect(L.sens(c)).toBe('dire')
  // La boîte plafonne à la dernière : au plus 120 jours d'écart.
  for (let i = 0; i < 20; i++) c = L.apres(c, true, auj)
  expect(c.b).toBe(L.INTERVALLES.length)
  expect(c.d).toBe(auj + 120)
  c = L.apres(c, false, auj)
  expect(c).toMatchObject({ b: 1, d: auj + 1 })
  expect(L.sens(undefined)).toBe('comprendre')
})

test('une séance : les phrases dues (les plus en retard d’abord), puis cinq nouvelles dans l’ordre', () => {
  const auj = 20000
  const cartes: Record<string, Carte> = {
    [L.id(phrases[0][0])]: { b: 2, d: auj, n: 2 },
    [L.id(phrases[1][0])]: { b: 1, d: auj - 3, n: 1 },
    [L.id(phrases[2][0])]: { b: 3, d: auj + 5, n: 3 }, // pas encore due
  }
  const s = L.composer(cartes, phrases, auj)
  expect(s.slice(0, 2)).toEqual([phrases[1], phrases[0]])
  expect(s.slice(2)).toEqual(phrases.slice(3, 3 + L.NOUVELLES))
  expect(s).not.toContain(phrases[2])

  // Beaucoup de retard : la séance reste courte.
  const enRetard: Record<string, Carte> = {}
  for (const p of phrases.slice(0, 40)) enRetard[L.id(p[0])] = { b: 1, d: auj - 1, n: 1 }
  expect(L.composer(enRetard, phrases, auj).length).toBe(L.REVUES_MAX + L.NOUVELLES)

  const b = L.bilan(cartes, phrases, auj)
  expect(b).toEqual({ vues: 3, ancrees: 0, dues: 2, restantes: phrases.length - 3, prochaine: 5 })
})
