import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from '@playwright/test'

// Le générateur d'exercices du Hub est un script de navigateur sans dépendance :
// on l'exécute dans un contexte isolé et on lit ce qu'il expose.
type Exercice = { q: string; r: string[]; e: string; c: string; n: number; fig?: { t: string } }
type Etat = { niv: number; suite: number; vus: number; justes: number }
const contexte: { EXERCICES?: {
  COMPETENCES: { id: string; theme: string }[]
  THEMES: { id: string }[]
  PALIERS: number
  generer: (id: string, palier: number, alea?: () => number) => Exercice
  apres: (etat: Etat | undefined, juste: boolean) => Etat
  fmt: (x: number) => string
} } = {}
runInNewContext(readFileSync(new URL('../../vr/hub/exercices.js', import.meta.url), 'utf8'), contexte)
const EX = contexte.EXERCICES!

// Un hasard reproductible (mulberry32), pour que l'échec d'un tirage se rejoue.
function graine(s: number) {
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

test('chaque compétence, à chaque palier, donne 4 réponses distinctes et une méthode', () => {
  // Beaucoup de tirages : on rassemble les défauts puis on vérifie une seule fois
  // (un expect par tirage rendrait le test très lent).
  const alea = graine(42)
  const defauts: string[] = []
  for (const c of EX.COMPETENCES) {
    for (let n = 1; n <= EX.PALIERS; n++) {
      for (let i = 0; i < 300; i++) {
        const ex = EX.generer(c.id, n, alea)
        const dit = `${c.id} ${n} : ${ex.q} → ${ex.r.join(' | ')}`
        if (ex.c !== c.id || ex.n !== n) defauts.push('étiquette ' + dit)
        if (new Set(ex.r).size !== 4) defauts.push('doublon ' + dit)
        if (/NaN|undefined|Infinity|null/.test(`${ex.q} ${ex.e} ${ex.r.join(' ')}`)) defauts.push('valeur ' + dit)
        if (ex.e.length < 20) defauts.push('méthode trop courte ' + dit)
      }
    }
  }
  expect(defauts.slice(0, 5)).toEqual([])
})

test('toutes les compétences appartiennent à un thème', () => {
  const themes = new Set(EX.THEMES.map((t) => t.id))
  for (const c of EX.COMPETENCES) expect(themes.has(c.theme)).toBe(true)
})

test('la réponse juste est la bonne', () => {
  const alea = graine(7)
  for (let i = 0; i < 500; i++) {
    const t = EX.generer('tables', 3, alea)
    const [a, b] = t.q.split(' = ')[0].split(' × ').map(Number)
    expect(t.r[0]).toBe(String(a * b))
    const p = EX.generer('priorites', 1, alea)
    const [x, y, z] = p.q.match(/\d+/g)!.map(Number)
    expect(p.r[0]).toBe(String(x + y * z))
    const eq = EX.generer('equations', 3, alea)
    const [k, m, s] = eq.q.match(/\d+/g)!.map(Number)
    expect(k * Number(eq.r[0]) + m).toBe(s)
  }
})

test('les nombres sont écrits à la française', () => {
  expect(EX.fmt(2.5)).toBe('2,5')
  expect(EX.fmt(-3)).toBe('−3')
  expect(EX.fmt(12500)).toBe('12 500')
  expect(EX.fmt(0.1 + 0.2)).toBe('0,3')
})

test('le palier monte après deux justes et descend après deux erreurs', () => {
  let e = EX.apres(undefined, true)
  expect(e.niv).toBe(1)
  e = EX.apres(e, true)
  expect(e.niv).toBe(2)
  e = EX.apres(e, false)
  expect(e.niv).toBe(2)
  e = EX.apres(e, false)
  expect(e.niv).toBe(1)
  // Jamais sous le premier palier ni au-dessus du dernier.
  e = EX.apres(EX.apres(e, false), false)
  expect(e.niv).toBe(1)
  let haut = { niv: EX.PALIERS, suite: 1, vus: 9, justes: 9 }
  haut = EX.apres(haut, true)
  expect(haut.niv).toBe(EX.PALIERS)
  expect(haut.justes).toBe(10)
})

test('une erreur se compte, et le prérequis le plus fragile se signale', () => {
  let e = EX.apres(undefined, false)
  e = EX.apres(e, true)
  expect(e.err).toBe(1)
  expect(e.vus).toBe(2)
  // Pythagore s'appuie sur le calcul mental : s'il est bas, c'est lui qu'on signale.
  const revoir = EX.prerequisFaible('pythagore', {
    puissances: { niv: 4, vus: 3 },
    mental: { niv: 1, vus: 3 },
    multiplier: { niv: 2, vus: 2 },
  })
  expect(revoir?.id).toBe('mental')
  // Rien à signaler sans historique suffisant.
  expect(EX.prerequisFaible('pythagore', { mental: { niv: 1, vus: 1 } })).toBeNull()
  expect(EX.prerequisFaible('tables', {})).toBeNull()
})
