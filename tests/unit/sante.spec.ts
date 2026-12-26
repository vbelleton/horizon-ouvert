import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from '@playwright/test'

// Santé en 10 secondes : une seule phrase, seulement quand quelque chose se répète.
type Jours = Record<string, Record<string, number>>
type Sante = {
  jourIso: (d: Date) => string
  lecture: (j: Jours, auj: string) => { domaine: string; texte: string } | null
  noter: (j: Jours, auj: string, id: string, v: number) => Jours
}
const ctx: { SANTE?: Sante; window?: unknown } = {}
ctx.window = ctx
runInNewContext(readFileSync(new URL('../../vr/hub/sante.js', import.meta.url), 'utf8'), ctx)
const S = ctx.SANTE!

test('le jour est le jour local, même tard le soir', () => {
  // Fuseau Europe/Paris (npm run test:unit) : 23 h 30 le 26 reste le 26.
  expect(S.jourIso(new Date(2026, 11, 26, 23, 30))).toBe('2026-12-26')
  expect(S.jourIso(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01')
})

test('rien à dire sans répétition', () => {
  expect(S.lecture({}, '2026-12-26')).toBeNull()
  expect(S.lecture({ '2026-12-26': { sommeil: 0, energie: 0, corps: 0 } }, '2026-12-26')).toBeNull()
})

test('trois nuits courtes dans la semaine : se coucher plus tôt', () => {
  const j = { '2026-12-26': { sommeil: 0 }, '2026-12-24': { sommeil: 0 }, '2026-12-20': { sommeil: 0 } }
  expect(S.lecture(j, '2026-12-26')!.domaine).toBe('sommeil')
  // Une nuit courte de plus de 7 jours ne compte plus.
  const vieux = { '2026-12-26': { sommeil: 0 }, '2026-12-24': { sommeil: 0 }, '2026-12-19': { sommeil: 0 } }
  expect(S.lecture(vieux, '2026-12-26')).toBeNull()
})

test('une douleur qui revient passe avant le reste', () => {
  const j: Jours = {}
  for (const d of ['2026-12-26', '2026-12-25', '2026-12-23']) j[d] = { sommeil: 0, corps: 0 }
  expect(S.lecture(j, '2026-12-26')!.domaine).toBe('corps')
})

test('noter garde 60 jours et complète la journée', () => {
  let j: Jours = { '2026-09-01': { sommeil: 2 }, '2026-12-26': { sommeil: 1 } }
  j = S.noter(j, '2026-12-26', 'energie', 2)
  expect(j).toEqual({ '2026-12-26': { sommeil: 1, energie: 2 } })
})
