import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from '@playwright/test'

// La logique de la frise est un script de navigateur sans dépendance : on
// l'exécute dans un contexte isolé et on lit ce qu'il expose.
type Temps = { a: number; m?: number; j?: number }
type Ev = { id: string; titre: string; nom: string; desc: string; debut: Temps; fin?: Temps }
type Q = { type: string; evs: Ev[]; choix: string[]; juste: number }
type Ligne = Record<string, { value: string }>
const contexte: { FRISE?: {
  EVENEMENTS: [string, string?][]
  lireTemps: (t: string, p: string | number) => Temps | null
  lireIdentifiants: (r: unknown) => Map<string, string>
  assembler: (ids: Map<string, string>, lignes: Ligne[], liste?: [string, string?][]) => { evenements: Ev[]; manquants: string[] }
  charger: (f: (u: string) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>) => Promise<{ evenements: Ev[]; manquants: string[] }>
  requeteSparql: (q: string[]) => string
  fmtAnnee: (a: number) => string
  siecle: (a: number) => number
  nomSiecle: (s: number) => string
  bornesSiecle: (s: number) => [number, number]
  ecart: (a: number, b: number) => number
  question: (evs: Ev[], h: Record<string, { ok: boolean; t: number }[]>, palier: number, alea: () => number, exclus?: Set<string>) => Q | null
  corriger: (q: Q, r: number | number[]) => { juste: boolean; places?: boolean[] }
  explication: (q: Q) => { lignes: { texte: string }[]; desc: string }
  aRetenir: (evs: Ev[], h: Record<string, { ok: boolean; t: number }[]>, max?: number) => Ev[]
  position: (a: number) => number
  apres: (e: { niv: number; suite: number } | null, juste: boolean) => { niv: number; suite: number }
} } = {}
runInNewContext(readFileSync(new URL('../../vr/hub/frise.js', import.meta.url), 'utf8'), Object.assign(contexte, { URLSearchParams }))
const F = contexte.FRISE!

function graine(s: number) {
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Une ligne de réponse SPARQL, telle que la renvoie query.wikidata.org.
const ligne = (qid: string, prop: string, t: string, prec: number, rang = 'NormalRank', desc?: string): Ligne => ({
  e: { value: 'http://www.wikidata.org/entity/' + qid },
  prop: { value: prop },
  t: { value: t },
  prec: { value: String(prec) },
  rang: { value: 'http://wikiba.se/ontology#' + rang },
  ...(desc ? { desc: { value: desc } } : {}),
})

test('les dates de Wikidata : précision, années avant notre ère, pas d’an zéro', () => {
  expect(F.lireTemps('1789-07-14T00:00:00Z', 11)).toEqual({ a: 1789, m: 7, j: 14 })
  expect(F.lireTemps('1515-01-01T00:00:00Z', 9)).toEqual({ a: 1515 })
  expect(F.lireTemps('1500-01-01T00:00:00Z', 7)).toBeNull() // un siècle : trop vague
  // Format RDF : -0043 = 44 av. J.-C., 0000 = 1 av. J.-C.
  expect(F.lireTemps('-0043-03-15T00:00:00Z', 11)).toEqual({ a: -44, m: 3, j: 15 })
  expect(F.lireTemps('0000-01-01T00:00:00Z', 9)).toEqual({ a: -1 })
  expect(F.fmtAnnee(-52)).toBe('52 av. J.-C.')
  expect(F.ecart(-1, 1)).toBe(1)
  expect(F.ecart(-52, 476)).toBe(527)
  expect(F.ecart(1515, 1789)).toBe(274)
})

test('les siècles, sans siècle zéro', () => {
  expect(F.nomSiecle(F.siecle(1515))).toBe('XVIe siècle')
  expect(F.nomSiecle(F.siecle(1600))).toBe('XVIe siècle')
  expect(F.nomSiecle(F.siecle(1601))).toBe('XVIIe siècle')
  expect(F.nomSiecle(F.siecle(79))).toBe('Ier siècle')
  expect(F.nomSiecle(F.siecle(-52))).toBe('Ier siècle av. J.-C.')
  expect(F.nomSiecle(F.siecle(2001))).toBe('XXIe siècle')
  expect(F.bornesSiecle(16)).toEqual([1501, 1600])
  expect(F.bornesSiecle(-1)).toEqual([-100, -1])
})

test('lire la réponse de Wikipédia : titres normalisés et redirections', () => {
  const ids = F.lireIdentifiants({ query: {
    normalized: [{ from: 'bataille de Marignan', to: 'Bataille de Marignan' }],
    redirects: [{ from: 'Mai 68', to: 'Mai 1968 en France' }],
    pages: [
      { title: 'Bataille de Marignan', pageprops: { wikibase_item: 'Q1' } },
      { title: 'Mai 1968 en France', pageprops: { wikibase_item: 'Q2' } },
      { title: 'Page manquante', missing: true },
    ],
  } })
  expect(ids.get('bataille de Marignan')).toBe('Q1')
  expect(ids.get('Mai 68')).toBe('Q2')
  expect(ids.size).toBe(2)
})

test('assembler : la bonne propriété, le rang préféré, la fin, ce qui manque', () => {
  const liste: [string, string?][] = [['Révolution française'], ['Bataille de Poitiers (732)', 'La bataille de Poitiers'], ['Sans date'], ['Assassinat de Jules César']]
  const ids = new Map([['Révolution française', 'Q6534'], ['Bataille de Poitiers (732)', 'Q2'], ['Sans date', 'Q3'], ['Assassinat de Jules César', 'Q4']])
  const { evenements, manquants } = F.assembler(ids, [
    ligne('Q6534', 'P571', '1700-01-01T00:00:00Z', 9), // création : moins prioritaire que le début
    ligne('Q6534', 'P580', '1789-05-05T00:00:00Z', 11, 'NormalRank', 'révolution en France'),
    ligne('Q6534', 'P582', '1799-11-09T00:00:00Z', 11),
    ligne('Q2', 'P585', '0733-01-01T00:00:00Z', 9, 'DeprecatedRank'),
    ligne('Q2', 'P585', '0731-01-01T00:00:00Z', 9),
    ligne('Q2', 'P585', '0732-10-25T00:00:00Z', 11, 'PreferredRank'),
    ligne('Q3', 'P585', '1500-01-01T00:00:00Z', 7),
    ligne('Q4', 'P585', '-0043-03-15T00:00:00Z', 11),
  ], liste)
  expect(manquants).toEqual(['Sans date'])
  expect(evenements.map((e) => [e.nom, e.debut.a, e.fin?.a])).toEqual([
    ['Assassinat de Jules César', -44, undefined],
    ['La bataille de Poitiers', 732, undefined],
    ['Révolution française', 1789, 1799],
  ])
  expect(evenements[2].desc).toBe('révolution en France')
})

test('si Wikidata compte les années comme les historiens, le repère recale tout', () => {
  const liste: [string, string?][] = [['Assassinat de Jules César'], ['Siège d\'Alésia'], ['Bataille de Marignan']]
  const ids = new Map([['Assassinat de Jules César', 'Q1'], ['Siège d\'Alésia', 'Q2'], ['Bataille de Marignan', 'Q3']])
  // Ici les années arrivent déjà en convention historique (-0044 = 44 av. J.-C.).
  const { evenements } = F.assembler(ids, [
    ligne('Q1', 'P585', '-0044-03-15T00:00:00Z', 11),
    ligne('Q2', 'P585', '-0052-01-01T00:00:00Z', 9),
    ligne('Q3', 'P585', '1515-09-13T00:00:00Z', 11),
  ], liste)
  expect(evenements.map((e) => e.debut.a)).toEqual([-52, -44, 1515])
})

test('charger : Wikipédia puis une seule requête Wikidata', async () => {
  const urls: string[] = []
  const r = await F.charger(async (u: string) => {
    urls.push(u)
    if (u.startsWith('https://fr.wikipedia.org/')) {
      const titres = new URL(u).searchParams.get('titles')!.split('|')
      return { ok: true, status: 200, json: async () => ({ query: { pages: titres.map((t, i) => ({ title: t, pageprops: { wikibase_item: 'Q' + (1000 + i + (titres[0] === F.EVENEMENTS[0][0] ? 0 : 50)) } })) } }) }
    }
    const requete = new URL(u).searchParams.get('query')!
    const qids = [...requete.matchAll(/wd:(Q\d+)/g)].map((m) => m[1])
    return { ok: true, status: 200, json: async () => ({ results: { bindings: qids.map((q, i) => ligne(q, 'P585', `${1000 + i}-01-01T00:00:00Z`, 9)) } }) }
  })
  expect(urls.filter((u) => u.includes('wikipedia')).length).toBe(Math.ceil(F.EVENEMENTS.length / 50))
  expect(urls.filter((u) => u.includes('query.wikidata.org')).length).toBe(1)
  expect(urls.every((u) => u.startsWith('https://'))).toBe(true)
  expect(urls[0]).toContain('origin=*') // sans quoi le navigateur refuse la réponse (CORS)
  expect(r.evenements.length).toBe(F.EVENEMENTS.length)
  expect(r.manquants).toEqual([])
})

test('aucun nom affiché ne révèle sa date', () => {
  const fautifs = F.EVENEMENTS.map(([t, n]) => n || t.replace(/\s*\([^)]*\)\s*$/, '')).filter((n) => /\d{2,}/.test(n))
  expect(fautifs).toEqual([])
  const titres = F.EVENEMENTS.map(([t]) => t)
  expect(new Set(titres).size).toBe(titres.length)
})

// Une frise de test : une année par événement, de -500 à 2020.
const EVS: Ev[] = Array.from({ length: 60 }, (_, i) => ({ id: 'Q' + i, titre: 't' + i, nom: 'Événement ' + i, desc: 'd' + i, debut: { a: -500 + Math.round(i * 42.7) + (i > 11 ? 1 : 0) } }))

test('les questions : années distinctes, écart du palier, une seule bonne réponse', () => {
  const alea = graine(7)
  const defauts: string[] = []
  const ecarts = [200, 60, 20, 5]
  for (let palier = 1; palier <= 4; palier++) {
    for (let i = 0; i < 500; i++) {
      const q = F.question(EVS, {}, palier, alea)
      if (!q) { defauts.push('pas de question'); continue }
      const annees = q.evs.map((e) => e.debut.a)
      if (new Set(q.choix).size !== q.choix.length) defauts.push('choix en double ' + q.choix)
      if (q.type === 'siecle') {
        const s = F.siecle(annees[0])
        if (q.choix[q.juste] !== F.nomSiecle(s)) defauts.push('mauvais siècle ' + annees[0])
        if (q.choix.some((c) => /^e siècle|^siècle/.test(c))) defauts.push('siècle zéro')
      } else {
        if (q.evs.length !== 3) defauts.push('pas trois événements')
        for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) if (F.ecart(annees[a], annees[b]) < Math.round(ecarts[palier - 1] / 4)) defauts.push(`écart trop petit ${annees}`)
        if (annees[q.juste] !== Math.min(...annees)) defauts.push('le plus ancien est faux')
      }
    }
  }
  expect(defauts).toEqual([])
})

test('corriger « ordre » et expliquer avec les écarts', () => {
  const q: Q = { type: 'ordre', evs: [EVS[30], EVS[2], EVS[50]], choix: [], juste: 1 }
  expect(F.corriger(q, [1, 0, 2]).juste).toBe(true)
  const faux = F.corriger(q, [0, 1, 2])
  expect(faux.juste).toBe(false)
  expect(faux.places).toEqual([false, false, true])
  const ex = F.explication(q)
  expect(ex.lignes.map((l) => l.texte)).toEqual([
    `${-EVS[2].debut.a} av. J.-C. · Événement 2`,
    `${EVS[30].debut.a} · Événement 30 (${F.ecart(EVS[2].debut.a, EVS[30].debut.a).toLocaleString('fr-FR')} ans après)`,
    `${EVS[50].debut.a} · Événement 50 (${F.ecart(EVS[30].debut.a, EVS[50].debut.a)} ans après)`,
  ])
})

test('ce qui a échappé revient, puis disparaît une fois retrouvé', () => {
  const h = { Q5: [{ ok: false, t: 1 }], Q9: [{ ok: false, t: 2 }, { ok: true, t: 3 }] }
  expect(F.aRetenir(EVS, h).map((e) => e.id)).toEqual(['Q5'])
  // Un événement raté est souvent la tête de la question suivante.
  const alea = graine(3)
  let vus = 0
  for (let i = 0; i < 200; i++) if (F.question(EVS, h, 2, alea)!.evs.some((e) => e.id === 'Q5')) vus++
  expect(vus).toBeGreaterThan(80)
})

test('la frise : chaque période a la même largeur', () => {
  expect(F.position(476)).toBeCloseTo(0.25)
  expect(F.position(1492)).toBeCloseTo(0.5)
  expect(F.position(1789)).toBeCloseTo(0.75)
  expect(F.position(-3000)).toBe(0)
  expect(F.position(2100)).toBe(1)
})

test('le palier monte après deux justes, redescend après deux erreurs', () => {
  let e = F.apres(null, true)
  e = F.apres(e, true)
  expect(e.niv).toBe(2)
  e = F.apres(F.apres(e, false), false)
  expect(e.niv).toBe(1)
})
