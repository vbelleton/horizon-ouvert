import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from '@playwright/test'

// Repérage des lacunes : le parcours monte domaine par domaine et s'arrête à la
// première question manquée ; la Classe en tire sa leçon du jour.
type Q = { id: string; d: string; n: number; q: string; r: string[]; e: string }
type Banque = { domaines: { id: string; nom: string }[]; questions: Q[] }
type Etat = { debut: number | null; domaines: Record<string, { niveau: number; fini: boolean; vues: string[] }>; manquees: string[] }
type Lecon = { notion: Q; pratique: Q | null; source: string } | null
type Reperage = {
  vide: () => Etat
  suivante: (e: Etat, b: Banque, h?: () => number) => Q | null
  apres: (e: Etat, q: Q, r: 'juste' | 'fausse' | 'nsp') => Etat
  termine: (e: Etat, b: Banque) => boolean
  bilan: (e: Etat, b: Banque) => { lignes: { id: string; etat: string; niveau: number | null }[]; aTravailler: { id: string }[] }
  lecon: (e: Etat | null, b: Banque, derniere: (id: string) => { ok: boolean } | null, jour: number, h?: () => number) => Lecon
}

const ctx: { SAVOIRS?: Banque; REPERAGE?: Reperage; window?: unknown } = {}
ctx.window = ctx
runInNewContext(readFileSync(new URL('../../vr/hub/savoirs.js', import.meta.url), 'utf8'), ctx)
runInNewContext(readFileSync(new URL('../../vr/hub/reperage.js', import.meta.url), 'utf8'), ctx)
const R = ctx.REPERAGE!
const B = ctx.SAVOIRS!
const zero = () => 0

test('le parcours commence par une question de fin de collège du premier domaine', () => {
  const q = R.suivante(R.vide(), B, zero)!
  expect(q.d).toBe(B.domaines[0]!.id)
  expect(q.n).toBe(1)
})

test('une réponse juste fait monter d’un niveau, une manquée clôt le domaine', () => {
  let e = R.vide()
  const q1 = R.suivante(e, B, zero)!
  e = R.apres(e, q1, 'juste')
  const q2 = R.suivante(e, B, zero)!
  expect(q2.d).toBe(q1.d)
  expect(q2.n).toBe(2)
  e = R.apres(e, q2, 'nsp')
  expect(e.manquees).toEqual([q2.id])
  const q3 = R.suivante(e, B, zero)!
  expect(q3.d).toBe(B.domaines[1]!.id)
  expect(q3.n).toBe(1)
  // L'état reçu n'est pas modifié.
  expect(R.vide().manquees).toEqual([])
})

test('tout su : 18 questions au plus, aucun domaine à travailler', () => {
  let e = R.vide()
  let n = 0
  for (let q = R.suivante(e, B, zero); q; q = R.suivante(e, B, zero)) { e = R.apres(e, q, 'juste'); n++ }
  expect(n).toBe(B.domaines.length * 3)
  expect(R.termine(e, B)).toBe(true)
  const b = R.bilan(e, B)
  expect(b.aTravailler).toEqual([])
  expect(b.lignes.every((l) => l.etat === 'Au-delà du bac')).toBe(true)
})

test('le bilan désigne les deux domaines les plus faibles', () => {
  let e = R.vide()
  const reponses: Record<string, ('juste' | 'fausse')[]> = {
    histoire: ['juste', 'juste', 'fausse'], geo: ['fausse'], sciences: ['juste', 'fausse'],
    lettres: ['juste', 'juste', 'juste'], eco: ['fausse'], institutions: ['juste', 'juste', 'fausse'],
  }
  const rang: Record<string, number> = {}
  for (let q = R.suivante(e, B, zero); q; q = R.suivante(e, B, zero)) {
    const k = (rang[q.d] = (rang[q.d] ?? -1) + 1)
    e = R.apres(e, q, reponses[q.d]![k]!)
  }
  const b = R.bilan(e, B)
  expect(b.aTravailler.map((l) => l.id).sort()).toEqual(['eco', 'geo'])
  expect(b.lignes.find((l) => l.id === 'geo')!.etat).toBe('Les bases du collège à revoir')
  expect(b.lignes.find((l) => l.id === 'lettres')!.etat).toBe('Au-delà du bac')
})

test('la leçon du jour part d’une notion manquée, et pratique dans le même domaine', () => {
  let e = R.vide()
  const q = R.suivante(e, B, zero)!
  e = R.apres(e, q, 'fausse')
  const l = R.lecon(e, B, () => null, 20000, zero)!
  expect(l.source).toBe('lacune')
  expect(l.notion.id).toBe(q.id)
  expect(l.pratique!.d).toBe(q.d)
  expect(l.pratique!.id).not.toBe(q.id)
})

test('une notion réussie depuis dans Apprendre ne fait plus la leçon', () => {
  let e = R.vide()
  const q = R.suivante(e, B, zero)!
  e = R.apres(e, q, 'fausse')
  const l = R.lecon(e, B, (id) => (id === q.id ? { ok: true } : null), 20000, zero)!
  expect(l.source).toBe('savoir')
})

test('sans repérage ni historique : une leçon tirée de la banque, qui change chaque jour', () => {
  const a = R.lecon(null, B, () => null, 20000, zero)!
  const b = R.lecon(null, B, () => null, 20001, zero)!
  expect(a.source).toBe('savoir')
  expect(a.notion.id).not.toBe(b.notion.id)
})
