import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from '@playwright/test'

// Le hall du Hub (« Que mérite mon attention aujourd'hui ? ») : on vérifie ce que
// composer() choisit de montrer, sans navigateur.
type Chose = { titre: string; detail: string; salle: string }
type Colonne = { id: string; nom: string; choses: Chose[]; vide: string }
const contexte: { HALL?: { composer: (etat: object) => Colonne[]; PAR_COLONNE: number } } = {}
runInNewContext(readFileSync(new URL('../../vr/hub/hall.js', import.meta.url), 'utf8'), contexte)
const HALL = contexte.HALL!

const DOMAINES = [
  { nom: 'Santé', q: 'Q santé ?' },
  { nom: 'Relations', q: 'Q relations ?' },
  { nom: 'Croissance', q: 'Q croissance ?' },
]
const colonne = (cols: Colonne[], id: string) => cols.find((c) => c.id === id)!

test('quatre colonnes, dans l’ordre de l’infographie', () => {
  expect(HALL.composer({}).map((c) => c.nom)).toEqual(['Nouveau', 'En cours', 'En attente', 'Mon cap'])
})

test('une première visite : le journal, la roue à remplir, rien en cours', () => {
  const cols = HALL.composer({ domaines: DOMAINES })
  expect(colonne(cols, 'nouveau').choses.map((c) => c.salle)).toEqual(['actualites'])
  expect(colonne(cols, 'encours').choses).toEqual([])
  expect(colonne(cols, 'encours').vide).not.toBe('')
  expect(colonne(cols, 'cap').choses[0]).toMatchObject({ titre: 'Ta roue des 7 domaines', salle: 'domaines' })
})

test('Mon cap montre le domaine important et peu nourri, avec sa question', () => {
  const notes = { Santé: { imp: 3, sat: 3 }, Relations: { imp: 5, sat: 1 } }
  const cap = colonne(HALL.composer({ domaines: DOMAINES, notes }), 'cap').choses[0]
  expect(cap.titre).toBe('Relations')
  expect(cap.detail).toContain('Q relations ?')
})

test('rien de neuf quand tous les titres ont été vus', () => {
  const cols = HALL.composer({ titresNeufs: 0, savoir: null })
  expect(colonne(cols, 'nouveau').choses).toEqual([])
})

test('en cours : ce qui a résisté, et l’exercice laissé en route', () => {
  const cols = HALL.composer({
    apprendre: [{ nom: 'Histoire', etat: 'Solide' }, { nom: 'Sciences', etat: 'À consolider' }],
    exercer: [
      { nom: 'Tables', etat: { niv: 5, suite: 0 } }, // au sommet : terminé, pas « en cours »
      { nom: 'Fractions', etat: { niv: 3, suite: 0 } },
      { nom: 'Pourcentages', etat: { niv: 2, suite: 1 } },
      { nom: 'Géométrie', etat: null },
    ],
    paliers: 5,
  })
  expect(colonne(cols, 'encours').choses.map((c) => c.titre)).toEqual(['Sciences', 'Pourcentages'])
  expect(colonne(cols, 'attente').choses.map((c) => c.titre)).toEqual(['Géométrie'])
})

test('jamais plus de deux choses par colonne, et jamais de chiffre', () => {
  const cols = HALL.composer({
    titresNeufs: 42,
    savoir: { domaine: 'Histoire' },
    apprendre: [{ nom: 'A', etat: 'À consolider' }, { nom: 'B', etat: 'À découvrir' }, { nom: 'C', etat: 'À découvrir' }],
    exercer: [{ nom: 'X', etat: { niv: 1, suite: -1 } }, { nom: 'Y', etat: null }],
    domaines: DOMAINES,
    notes: { Santé: { imp: 5, sat: 2 } },
    jour: 20000,
  })
  for (const c of cols) {
    expect(c.choses.length).toBeLessThanOrEqual(HALL.PAR_COLONNE)
    for (const chose of c.choses) expect(chose.titre + chose.detail).not.toMatch(/\d/)
  }
})

test('ce qui attend change d’un jour à l’autre', () => {
  const apprendre = ['A', 'B', 'C'].map((nom) => ({ nom, etat: 'À découvrir' }))
  const titres = [0, 1, 2].map((jour) => colonne(HALL.composer({ apprendre, jour }), 'attente').choses[0].titre)
  expect(new Set(titres).size).toBe(3)
})
