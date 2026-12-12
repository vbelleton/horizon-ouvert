import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from '@playwright/test'

type Pt = [number, number]
const contexte: { FORMES?: { reconnaitre: (p: Pt[]) => null | { type: string; sommets?: Pt[]; rx?: number; ry?: number } } } = {}
runInNewContext(readFileSync(new URL('../../vr/hub/formes.js', import.meta.url), 'utf8'), contexte)
const { reconnaitre } = contexte.FORMES!

// Un tremblement de main, reproductible.
let graine = 7
const bruit = (amp: number) => { graine = (graine * 16807) % 2147483647; return ((graine / 2147483647) - 0.5) * 2 * amp }

function segment(a: Pt, b: Pt, n: number, amp: number): Pt[] {
  return Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / (n - 1) + bruit(amp), a[1] + ((b[1] - a[1]) * i) / (n - 1) + bruit(amp)] as Pt)
}

test('une droite tremblée devient une droite', () => {
  expect(reconnaitre(segment([100, 100], [600, 300], 40, 4))?.type).toBe('ligne')
})

test('un cercle tremblé devient un cercle, une ellipse reste une ellipse', () => {
  const cercle = Array.from({ length: 60 }, (_, i) => [400 + 150 * Math.cos((i / 60) * 2 * Math.PI) + bruit(4), 300 + 150 * Math.sin((i / 60) * 2 * Math.PI) + bruit(4)] as Pt)
  const c = reconnaitre(cercle)
  expect(c?.type).toBe('ellipse')
  expect(c?.rx).toBeCloseTo(c!.ry!, 5)
  const ovale = Array.from({ length: 60 }, (_, i) => [400 + 240 * Math.cos((i / 60) * 2 * Math.PI) + bruit(3), 300 + 110 * Math.sin((i / 60) * 2 * Math.PI) + bruit(3)] as Pt)
  const o = reconnaitre(ovale)
  expect(o?.type).toBe('ellipse')
  expect(Math.abs(o!.rx! - o!.ry!)).toBeGreaterThan(80)
})

test('un rectangle tremblé devient un rectangle droit', () => {
  const r = [
    ...segment([100, 100], [500, 104], 20, 3),
    ...segment([500, 104], [497, 350], 15, 3),
    ...segment([497, 350], [102, 346], 20, 3),
    ...segment([102, 346], [104, 112], 15, 3),
  ]
  const f = reconnaitre(r)
  expect(f?.type).toBe('rectangle')
  const [a, b] = f!.sommets!
  expect(Math.abs(a[1] - b[1])).toBeLessThan(0.5) // côté du haut parfaitement horizontal
})

test('un triangle devient un triangle', () => {
  const t = [...segment([100, 400], [300, 100], 20, 3), ...segment([300, 100], [500, 400], 20, 3), ...segment([500, 400], [110, 395], 20, 3)]
  expect(reconnaitre(t)?.type).toBe('triangle')
})

test('un gribouillis ou une courbe ouverte restent tels quels', () => {
  const vague = Array.from({ length: 50 }, (_, i) => [100 + i * 10, 300 + 80 * Math.sin(i / 4)] as Pt)
  expect(reconnaitre(vague)).toBeNull()
  const gribouillis = Array.from({ length: 60 }, (_, i) => [300 + 120 * Math.sin(i * 1.7) + bruit(40), 300 + 120 * Math.cos(i * 2.3) + bruit(40)] as Pt)
  expect(reconnaitre(gribouillis)).toBeNull()
  expect(reconnaitre([[0, 0], [3, 3], [5, 5]])).toBeNull() // un point, pas une forme
})
