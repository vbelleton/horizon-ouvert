import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from '@playwright/test'

type Pos = { elevation: number, azimut: number }
type Astres = {
  soleil: (d: Date, lat: number, lon: number) => Pos & { dec: number, lonSub: number }
  lune: (d: Date, lat: number, lon: number) => Pos & { phase: number, eclairee: number }
  nomPhase: (p: number) => string
  leverCoucher: (d: Date, lat: number, lon: number) => { lever: Date | null, coucher: Date | null }
}
const contexte: { ASTRES?: Astres } = {}
runInNewContext(readFileSync(new URL('../../vr/hub/astres.js', import.meta.url), 'utf8'), { ...contexte, Date, Math, globalThis: contexte })
const A = contexte.ASTRES!
const PARIS = [48.857, 2.352] as const
const heure = (d: Date | null) => d && d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
const minutes = (hhmm: string | null) => { const [h, m] = (hhmm || '0:0').split(':').map(Number); return h * 60 + m }

test('le soleil de midi au solstice d’été, à Paris', () => {
  const s = A.soleil(new Date('2026-06-21T11:51:00Z'), ...PARIS)
  expect(Math.abs(s.elevation - 64.6)).toBeLessThan(0.6)
  expect(Math.abs(s.azimut - 180)).toBeLessThan(3)
  expect(Math.abs(s.dec - 23.44)).toBeLessThan(0.1)
})

test('le soleil est couché à minuit', () => {
  expect(A.soleil(new Date('2026-12-12T23:00:00Z'), ...PARIS).elevation).toBeLessThan(-40)
})

test('lever et coucher du soleil à Paris, à quelques minutes près', () => {
  const ete = A.leverCoucher(new Date('2026-06-21T10:00:00Z'), ...PARIS)
  const hiver = A.leverCoucher(new Date('2026-12-21T10:00:00Z'), ...PARIS)
  // Éphémérides : 5 h 47 / 21 h 58 le 21 juin, 8 h 42 / 16 h 56 le 21 décembre.
  const ecarts = [
    minutes(heure(ete.lever)) - minutes('05:47'), minutes(heure(ete.coucher)) - minutes('21:58'),
    minutes(heure(hiver.lever)) - minutes('08:42'), minutes(heure(hiver.coucher)) - minutes('16:56'),
  ]
  expect(Math.max(...ecarts.map(Math.abs))).toBeLessThanOrEqual(4)
})

test('les phases de la lune tombent aux bonnes dates', () => {
  const pleine = A.lune(new Date('2026-01-03T10:03:00Z'), ...PARIS)
  const nouvelle = A.lune(new Date('2026-01-18T19:52:00Z'), ...PARIS)
  expect(pleine.eclairee).toBeGreaterThan(0.97)
  expect(A.nomPhase(pleine.phase)).toBe('pleine lune')
  expect(nouvelle.eclairee).toBeLessThan(0.03)
  expect(A.nomPhase(nouvelle.phase)).toBe('nouvelle lune')
})
