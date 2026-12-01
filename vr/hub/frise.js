/* La frise : remettre l'histoire dans l'ordre, salle du Hub.
 *
 * La liste des événements est choisie à la main (ce qui compte pour la culture
 * générale) ; les dates et les descriptions viennent de Wikidata (licence CC0),
 * lues au premier passage puis gardées 30 jours dans ce navigateur. Ce ne sont
 * pas des données personnelles.
 *
 * Trois sortes de questions : lequel est le plus ancien, remettre trois
 * événements dans l'ordre, en quel siècle. Après chaque réponse, les événements
 * apparaissent sur la frise avec leur date et l'écart qui les sépare : c'est ça
 * qui fait retenir. Une série de 8, puis « c'est assez pour aujourd'hui ».
 *
 * Pas d'objet Date : une année avant notre ère n'y tient pas proprement. On garde
 * des entiers, avec la convention des historiens : -44 = 44 av. J.-C., pas d'an zéro.
 *
 * Le haut du fichier (la logique) ne dépend de rien et se teste seul ; la salle
 * elle-même est construite par le Hub, qui lui passe ses outils (voir HUB_SALLES).
 */
;(function (racine) {
  'use strict'

  // [titre exact de l'article de Wikipédia en français (une redirection marche),
  //  nom affiché si le titre ne convient pas]. Le nom affiché ne doit jamais
  //  contenir la date : la question porterait sa propre réponse.
  const EVENEMENTS = [
    // Antiquité
    ['Bataille de Marathon'],
    ['Bataille de Gaugamèles', 'La bataille de Gaugamèles (Alexandre bat Darius)'],
    ['Siège d\'Alésia'],
    ['Assassinat de Jules César'],
    ['Bataille d\'Actium'],
    ['Grand incendie de Rome'],
    ['Éruption du Vésuve en 79', 'L’éruption du Vésuve qui ensevelit Pompéi'],
    ['Édit de Milan'],
    ['Premier concile de Nicée'],
    ['Sac de Rome (410)', 'Le sac de Rome par les Wisigoths'],
    ['Chute de l\'Empire romain d\'Occident'],
    // Moyen Âge
    ['Hégire'],
    ['Bataille de Poitiers (732)', 'La bataille de Poitiers (Charles Martel)'],
    ['Traité de Verdun'],
    ['Schisme de 1054', 'Le grand schisme entre Rome et Constantinople'],
    ['Bataille d\'Hastings'],
    ['Première croisade'],
    ['Bataille de Bouvines'],
    ['Magna Carta'],
    ['Guerre de Cent Ans'],
    ['Peste noire'],
    ['Bataille d\'Azincourt'],
    ['Siège d\'Orléans', 'Le siège d’Orléans délivré par Jeanne d’Arc'],
    ['Chute de Constantinople'],
    ['Bible de Gutenberg', 'La Bible de Gutenberg, premier grand livre imprimé'],
    // Temps modernes
    ['Premier voyage de Christophe Colomb', 'Christophe Colomb atteint l’Amérique'],
    ['Bataille de Marignan'],
    ['Quatre-vingt-quinze thèses', 'Luther publie ses quatre-vingt-quinze thèses'],
    ['Ordonnance de Villers-Cotterêts'],
    ['De revolutionibus orbium coelestium', 'Copernic publie que la Terre tourne autour du Soleil'],
    ['Massacre de la Saint-Barthélemy'],
    ['Édit de Nantes'],
    ['Assassinat d\'Henri IV'],
    ['Guerre de Trente Ans'],
    ['Discours de la méthode', 'Descartes publie le Discours de la méthode'],
    ['Traités de Westphalie'],
    ['Édit de Fontainebleau (1685)', 'La révocation de l’édit de Nantes'],
    ['Philosophiæ naturalis principia mathematica', 'Newton publie les Principia (la gravitation)'],
    ['Encyclopédie ou Dictionnaire raisonné des sciences, des arts et des métiers', 'L’Encyclopédie de Diderot et d’Alembert'],
    ['Déclaration d\'indépendance des États-Unis'],
    // Époque contemporaine
    ['Prise de la Bastille'],
    ['Déclaration des droits de l\'homme et du citoyen de 1789', 'La Déclaration des droits de l’homme et du citoyen'],
    ['Exécution de Louis XVI'],
    ['Sacre de Napoléon Ier'],
    ['Bataille d\'Austerlitz'],
    ['Bataille de Waterloo'],
    ['Révolution de Juillet', 'Les Trois Glorieuses (révolution de Juillet)'],
    ['Révolution française de 1848', 'La révolution de Février, qui fonde la IIe République'],
    ['Décret d\'abolition de l\'esclavage du 27 avril 1848', 'L’abolition de l’esclavage en France (Schœlcher)'],
    ['L\'Origine des espèces', 'Darwin publie L’Origine des espèces'],
    ['Guerre de Sécession'],
    ['Les Misérables', 'Victor Hugo publie Les Misérables'],
    ['Guerre franco-allemande de 1870', 'La guerre franco-prussienne'],
    ['Commune de Paris (1871)', 'La Commune de Paris'],
    ['Tour Eiffel', 'L’inauguration de la tour Eiffel'],
    ['Loi de séparation des Églises et de l\'État'],
    ['Naufrage du Titanic'],
    ['Première Guerre mondiale'],
    ['Bataille de Verdun'],
    ['Révolution d\'Octobre'],
    ['Armistice de 1918', 'L’armistice de Rethondes'],
    ['Traité de Versailles (1919)', 'Le traité de Versailles, qui clôt la Grande Guerre'],
    ['Krach de 1929', 'Le krach boursier de Wall Street'],
    ['Front populaire (France)', 'Le Front populaire'],
    ['Seconde Guerre mondiale'],
    ['Appel du 18 Juin', 'L’appel du général de Gaulle depuis Londres'],
    ['Débarquement de Normandie'],
    ['Bombardements atomiques d\'Hiroshima et Nagasaki'],
    ['Charte des Nations unies'],
    ['Guerre d\'Algérie'],
    ['Traité de Rome (1957)', 'Le traité de Rome, naissance de la CEE'],
    ['Vostok 1', 'Gagarine, premier homme dans l’espace'],
    ['Crise des missiles de Cuba'],
    ['Assassinat de John F. Kennedy'],
    ['Mai 68', 'Les événements de mai en France (grève générale)'],
    ['Apollo 11', 'Les premiers pas de l’homme sur la Lune'],
    ['Premier choc pétrolier'],
    ['Abolition de la peine de mort en France'],
    ['Catastrophe nucléaire de Tchernobyl'],
    ['Chute du mur de Berlin'],
    ['Dislocation de l\'URSS'],
    ['Traité de Maastricht'],
    ['Génocide des Tutsi au Rwanda'],
    ['Attentats du 11 septembre 2001', 'Les attentats contre le World Trade Center'],
    ['Crise financière mondiale de 2007-2008', 'La crise financière des subprimes'],
    ['Printemps arabe'],
    ['Pandémie de Covid-19', 'La pandémie de Covid'],
    ['Invasion de l\'Ukraine par la Russie en 2022', 'L’invasion de l’Ukraine par la Russie'],
  ]

  // Où lire la date, dans l'ordre : moment précis, début, publication, lancement,
  // inauguration, création. P582 = fin (pour les guerres, les révolutions).
  const PROPRIETES = ['P585', 'P580', 'P577', 'P619', 'P1619', 'P571']
  const FIN = 'P582'

  // Repère de contrôle : si la date de cet événement sort décalée d'un an, toutes
  // les années avant notre ère sont recalées (voir anneeRdf).
  const ANCRE = { titre: 'Assassinat de Jules César', a: -44 }

  // Les grandes périodes de l'histoire, telles qu'on les enseigne en France.
  const PERIODES = [
    { nom: 'Antiquité', de: -800, a: 476 },
    { nom: 'Moyen Âge', de: 476, a: 1492 },
    { nom: 'Temps modernes', de: 1492, a: 1789 },
    { nom: 'Époque contemporaine', de: 1789, a: 2030 },
  ]

  const SERIE = 8
  const PALIERS = 4
  // Écart minimal (en années) entre deux événements d'une même question, par palier.
  const ECARTS = [200, 60, 20, 5]

  // ---- Lire Wikidata -------------------------------------------------------------

  // Le service de requêtes (format RDF) compte les années comme les astronomes :
  // 0 = 1 av. J.-C., -43 = 44 av. J.-C. On repasse à la convention des historiens.
  function anneeRdf(y) { return y <= 0 ? y - 1 : y }

  // « 1789-07-14T00:00:00Z », précision 9 = année, 10 = mois, 11 = jour.
  function lireTemps(iso, precision) {
    const m = /^(-?)(\d+)-(\d\d)-(\d\d)T/.exec(String(iso || ''))
    const p = Number(precision)
    if (!m || !(p >= 9)) return null
    const t = { a: anneeRdf((m[1] ? -1 : 1) * Number(m[2])) }
    if (p >= 10) t.m = Number(m[3])
    if (p >= 11) t.j = Number(m[4])
    return t
  }

  function requeteSparql(qids) {
    const blocs = [...PROPRIETES, FIN].map((p) => `{ ?e p:${p} ?st . ?st psv:${p} ?v . BIND("${p}" AS ?prop) }`).join(' UNION ')
    return `SELECT ?e ?desc ?prop ?t ?prec ?rang WHERE {
  VALUES ?e { ${qids.map((q) => 'wd:' + q).join(' ')} }
  OPTIONAL { ?e schema:description ?desc . FILTER(LANG(?desc) = "fr") }
  ${blocs}
  ?st wikibase:rank ?rang .
  ?v wikibase:timeValue ?t ; wikibase:timePrecision ?prec .
}`
  }

  // Réponse de Wikipédia (titres → identifiants Wikidata), redirections comprises.
  function lireIdentifiants(reponse) {
    const q = (reponse && reponse.query) || {}
    const alias = new Map()
    for (const n of q.normalized || []) alias.set(n.to, n.from)
    for (const r of q.redirects || []) alias.set(r.to, alias.get(r.from) || r.from)
    const ids = new Map()
    for (const page of q.pages || []) {
      const qid = page.pageprops && page.pageprops.wikibase_item
      if (qid) ids.set(alias.get(page.title) || page.title, qid)
    }
    return ids
  }

  // Assemble les événements : pour chacun, la première propriété qui donne une date
  // à l'année près (rang « préféré » d'abord), et la fin si elle tombe une autre année.
  function assembler(ids, lignes, liste) {
    liste = liste || EVENEMENTS
    const parQid = new Map()
    for (const l of lignes || []) {
      const qid = String(l.e && l.e.value || '').split('/').pop()
      if (!qid) continue
      const o = parQid.get(qid) || { desc: '', dates: {} }
      if (l.desc && l.desc.value) o.desc = l.desc.value
      const rang = String(l.rang && l.rang.value || '')
      if (!/Deprecated/.test(rang)) {
        const t = lireTemps(l.t && l.t.value, l.prec && l.prec.value)
        const p = l.prop && l.prop.value
        if (t && p) (o.dates[p] = o.dates[p] || []).push({ t, pref: /Preferred/.test(rang) })
      }
      parQid.set(qid, o)
    }
    const premiere = (l) => l && (l.find((x) => x.pref) || l[0]).t
    const evenements = []
    const manquants = []
    for (const [titre, nom] of liste) {
      const qid = ids.get(titre)
      const o = qid && parQid.get(qid)
      const p = o && PROPRIETES.find((x) => o.dates[x])
      if (!p) { manquants.push(titre); continue }
      const debut = premiere(o.dates[p])
      const fin = premiere(o.dates[FIN])
      const ev = { id: qid, titre, nom: nom || titre.replace(/\s*\([^)]*\)\s*$/, ''), desc: o.desc, debut: { a: debut.a } }
      if (fin && fin.a > debut.a && (p === 'P580' || p === 'P585')) ev.fin = { a: fin.a }
      evenements.push(ev)
    }
    // Contrôle du décalage d'un an avant notre ère, sur un repère sûr.
    const ancre = evenements.find((e) => e.titre === ANCRE.titre)
    if (ancre && ancre.debut.a !== ANCRE.a) {
      const d = ANCRE.a - ancre.debut.a
      if (Math.abs(d) === 1) for (const e of evenements) if (e.debut.a < 0) e.debut.a += d
    }
    evenements.sort((x, y) => x.debut.a - y.debut.a)
    return { evenements, manquants }
  }

  // Lit tout depuis Wikipédia et Wikidata. `chercher` est fetch (remplaçable en test).
  async function charger(chercher) {
    const json = async (url) => {
      const r = await chercher(url, { headers: { Accept: 'application/json' } })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return r.json()
    }
    const ids = new Map()
    const titres = EVENEMENTS.map(([t]) => t)
    for (let i = 0; i < titres.length; i += 50) {
      const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'pageprops', ppprop: 'wikibase_item', redirects: '1', origin: '*', titles: titres.slice(i, i + 50).join('|') })
      for (const [k, v] of lireIdentifiants(await json('https://fr.wikipedia.org/w/api.php?' + q))) ids.set(k, v)
    }
    if (!ids.size) throw new Error('aucun identifiant')
    const q = new URLSearchParams({ format: 'json', query: requeteSparql([...new Set(ids.values())]) })
    const d = await json('https://query.wikidata.org/sparql?' + q)
    return assembler(ids, d.results && d.results.bindings)
  }

  // ---- Dire les dates --------------------------------------------------------------

  function romain(n) {
    const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
    let s = ''
    for (const [v, r] of t) while (n >= v) { s += r; n -= v }
    return s
  }
  const fmtAnnee = (a) => (a < 0 ? `${-a} av. J.-C.` : String(a))
  const fmtDuree = (ev) => (ev.fin ? `${fmtAnnee(ev.debut.a)}–${fmtAnnee(ev.fin.a)}` : fmtAnnee(ev.debut.a))
  // Le siècle, signé : 16 = XVIe siècle, -1 = Ier siècle av. J.-C. (pas de siècle zéro).
  const siecle = (a) => (a > 0 ? Math.ceil(a / 100) : -Math.ceil(-a / 100))
  function nomSiecle(s) {
    const n = Math.abs(s)
    return `${romain(n)}${n === 1 ? 'er' : 'e'} siècle${s < 0 ? ' av. J.-C.' : ''}`
  }
  function bornesSiecle(s) {
    return s > 0 ? [(s - 1) * 100 + 1, s * 100] : [s * 100, (s + 1) * 100 - 1]
  }
  // Années entre deux dates (il n'y a pas d'an zéro : de 1 av. J.-C. à 1, un an).
  const ecart = (a, b) => { const [x, y] = a < b ? [a, b] : [b, a]; return y - x - (x < 0 && y > 0 ? 1 : 0) }
  const periode = (a) => PERIODES.find((p) => a < p.a) || PERIODES[PERIODES.length - 1]
  const ans = (n) => (n <= 1 ? `${n} an` : `${n.toLocaleString('fr-FR')} ans`)

  // ---- Les questions -----------------------------------------------------------------

  function melanger(liste, alea) {
    const a = liste.slice()
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
    return a
  }

  const derniere = (h, id) => { const l = h && h[id]; return l && l.length ? l[l.length - 1] : null }

  // Trois événements (ou n) d'années différentes et assez éloignées pour le palier.
  // Le premier est de préférence un événement raté, sinon un jamais vu.
  function tirer(evs, h, n, ecartMin, alea, exclus) {
    const libres = evs.filter((e) => !(exclus && exclus.has(e.id)))
    const pool = libres.length >= n ? libres : evs
    const rates = pool.filter((e) => { const d = derniere(h, e.id); return d && !d.ok })
    const neufs = pool.filter((e) => !derniere(h, e.id))
    const tete = rates.length && alea() < 0.6 ? rates : neufs.length ? neufs : pool
    for (let essai = 0; essai < 300; essai++) {
      const min = essai < 200 ? ecartMin : Math.max(1, Math.round(ecartMin / 4))
      const choix = [tete[Math.floor(alea() * tete.length)]]
      for (const e of melanger(pool, alea)) {
        if (choix.length === n) break
        if (choix.every((c) => c.id !== e.id && ecart(c.debut.a, e.debut.a) >= min)) choix.push(e)
      }
      if (choix.length === n) return choix
    }
    return null
  }

  // type : ancien (lequel est le plus ancien), ordre (remettre dans l'ordre), siecle.
  function question(evs, h, palier, alea, exclus) {
    alea = alea || Math.random
    palier = Math.min(Math.max(palier || 1, 1), PALIERS)
    const types = palier === 1 ? ['ancien', 'ancien', 'siecle'] : ['ancien', 'ordre', 'ordre', 'siecle']
    const type = types[Math.floor(alea() * types.length)]
    if (type === 'siecle') {
      const [ev] = tirer(evs, h, 1, 0, alea, exclus) || []
      if (!ev) return null
      const s = siecle(ev.debut.a)
      // Deux siècles voisins (plus loin au premier palier), jamais le « siècle zéro ».
      const pas = palier === 1 ? 2 : 1
      const voisins = []
      for (let k = 1; voisins.length < 2 && k < 10; k++) {
        for (const v of melanger([s - k * pas, s + k * pas], alea)) {
          if (v !== 0 && v <= 21 && voisins.length < 2 && !voisins.includes(v)) voisins.push(v)
        }
      }
      const props = melanger([s, ...voisins], alea)
      return { type, evs: [ev], choix: props.map(nomSiecle), juste: props.indexOf(s) }
    }
    const trois = tirer(evs, h, 3, ECARTS[palier - 1], alea, exclus)
    if (!trois) return null
    const affiche = melanger(trois, alea)
    const plusAncien = affiche.reduce((m, e, i) => (e.debut.a < affiche[m].debut.a ? i : m), 0)
    return { type, evs: affiche, choix: affiche.map((e) => e.nom), juste: plusAncien }
  }

  // Corrige une réponse. Pour « ordre », reponse = les indices dans l'ordre cliqué.
  function corriger(q, reponse) {
    if (q.type === 'ordre') {
      const vrai = q.evs.map((_, i) => i).sort((a, b) => q.evs[a].debut.a - q.evs[b].debut.a)
      const places = q.evs.map((_, i) => reponse.indexOf(i) === vrai.indexOf(i))
      return { juste: places.every(Boolean), places, vrai }
    }
    return { juste: reponse === q.juste }
  }

  // Ce qu'on montre après la réponse : chaque événement avec sa date, et l'écart.
  function explication(q) {
    if (q.type === 'siecle') {
      const ev = q.evs[0]
      const s = siecle(ev.debut.a)
      const [de, a] = bornesSiecle(s)
      let t = `${ev.nom} : ${fmtDuree(ev)}. Le ${nomSiecle(s)} va de ${fmtAnnee(de)} à ${fmtAnnee(a)}.`
      if (ev.debut.a > 100 && ev.debut.a % 100) t += ` Astuce : on prend les centaines et on ajoute un (${Math.floor(ev.debut.a / 100)} + 1 = ${s}).`
      else if (ev.debut.a > 0 && ev.debut.a % 100 === 0) t += ` Une année ronde termine son siècle : ${ev.debut.a} est la dernière année du ${nomSiecle(s)}.`
      return { lignes: [{ ev, texte: t }], desc: ev.desc }
    }
    const tries = q.evs.slice().sort((x, y) => x.debut.a - y.debut.a)
    return {
      lignes: tries.map((ev, i) => ({
        ev,
        texte: `${fmtDuree(ev)} · ${ev.nom}` + (i ? ` (${ans(ecart(tries[i - 1].debut.a, ev.debut.a))} après)` : ''),
      })),
      desc: tries[0].desc ? `${tries[0].nom} : ${tries[0].desc}.` : '',
    }
  }

  // Le palier suit la personne : deux justes de suite font monter, deux erreurs
  // de suite font redescendre. Il n'est jamais affiché.
  function apres(etat, juste) {
    const e = Object.assign({ niv: 1, suite: 0 }, etat || {})
    if (juste) {
      e.suite = e.suite > 0 ? e.suite + 1 : 1
      if (e.suite >= 2 && e.niv < PALIERS) { e.niv++; e.suite = 0 }
    } else {
      e.suite = e.suite < 0 ? e.suite - 1 : -1
      if (e.suite <= -2 && e.niv > 1) { e.niv--; e.suite = 0 }
    }
    return e
  }

  // Ce qui a échappé et n'a pas été retrouvé depuis : la dernière réponse est fausse.
  function aRetenir(evs, h, max) {
    return evs
      .filter((e) => { const d = derniere(h, e.id); return d && !d.ok })
      .sort((x, y) => derniere(h, y.id).t - derniere(h, x.id).t)
      .slice(0, max || 6)
      .sort((x, y) => x.debut.a - y.debut.a)
  }

  // Position sur la frise (0 à 1) : chaque période a la même largeur, sinon
  // l'Antiquité écraserait tout le reste.
  function position(a) {
    const n = PERIODES.length
    for (let i = 0; i < n; i++) {
      const p = PERIODES[i]
      if (a < p.a || i === n - 1) {
        const k = Math.min(Math.max((a - p.de) / (p.a - p.de), 0), 1)
        return (i + k) / n
      }
    }
    return 1
  }

  const FRISE = {
    EVENEMENTS, PERIODES, PALIERS, SERIE, ANCRE,
    anneeRdf, lireTemps, requeteSparql, lireIdentifiants, assembler, charger,
    fmtAnnee, fmtDuree, siecle, nomSiecle, bornesSiecle, ecart, periode, romain,
    question, corriger, explication, apres, aRetenir, position,
  }
  racine.FRISE = FRISE

  // ---- La salle ----------------------------------------------------------------------
  //
  // Construite par le Hub au démarrage : il appelle chaque fonction de HUB_SALLES
  // avec ses outils (toiles, couleurs, navigation).

  racine.HUB_SALLES = (racine.HUB_SALLES || []).concat(function construireFrise(H) {
    const { C, SANS, SERIF, DESSINS, rect, paragraphe, plaque, maj, surCercle, allerA, rafraichirCliquables } = H
    const CLE = 'horizon-ouvert.frise.v1'
    const CLE_DONNEES = 'horizon-ouvert.frise.donnees.v1'
    const TRENTE_JOURS = 30 * 24 * 3600 * 1000

    // Le thème du Hub (theme.js) : verre dépoli, cyan pour ce qui se touche, or pour ce qui compte.
    const T = racine.HUB_THEME || {}
    const verre = T.verre || ((ctx, x, y, w, h, r) => rect(ctx, x, y, w, h, r, 'rgba(14,20,40,0.9)', null))
    const alpha = T.alpha || ((hex, a) => hex)
    const JUSTE = C.juste || C.sauge
    const CLAIR = C.clair || '#e4e7ec'
    H.ciels.frise = () => H.ciel((T.CIELS && T.CIELS.apprendre) || [[0, '#0B1020'], [1, '#04060D']])

    // Historique : ce qui a été su ou raté, par événement. Jamais écrasé s'il est illisible.
    let memoire = { h: {}, palier: null }
    let lisible = true
    try {
      const brut = localStorage.getItem(CLE)
      if (brut) memoire = JSON.parse(brut)
      if (!memoire || typeof memoire.h !== 'object') throw new Error('format')
    } catch (e) {
      lisible = false
      memoire = { h: {}, palier: null }
      console.warn('[frise] historique illisible, il ne sera pas modifié', e)
    }
    function enregistrer() {
      if (!lisible) return
      try { localStorage.setItem(CLE, JSON.stringify(memoire)) } catch (e) { /* stockage indisponible : la séance continue */ }
    }
    // Une réponse : les événements sus, ceux qui ont échappé, et le palier (une fois).
    function noter(sus, rates, juste) {
      const t = Date.now()
      for (const id of sus) (memoire.h[id] = memoire.h[id] || []).push({ ok: true, t })
      for (const id of rates) (memoire.h[id] = memoire.h[id] || []).push({ ok: false, t })
      memoire.palier = apres(memoire.palier, juste)
      enregistrer()
    }

    // ---- Dessins

    DESSINS.friseBande = (ctx, W, H2, d) => {
      verre(ctx, 4, 4, W - 8, H2 - 8, 26, {})
      const m = 60
      const L = W - 2 * m
      const y = H2 * 0.5
      const n = PERIODES.length
      PERIODES.forEach((p, i) => {
        const x = m + (L * i) / n
        rect(ctx, x + 3, y - H2 * 0.06, L / n - 6, H2 * 0.12, H2 * 0.06, alpha(C.or, i % 2 ? 0.3 : 0.18), null)
        ctx.textAlign = 'center'
        ctx.fillStyle = C.doux
        ctx.font = `600 ${H2 * 0.085}px ${SANS}`
        ctx.fillText(p.nom.toUpperCase(), x + L / n / 2, y + H2 * 0.2)
        if (i) {
          ctx.fillStyle = C.or
          ctx.font = `600 ${H2 * 0.08}px ${SANS}`
          ctx.fillText(String(p.de), x, y - H2 * 0.1)
        }
      })
      // Les événements de la question, une fois la réponse donnée.
      const marques = (d.marques || []).slice().sort((a, b) => a.a - b.a)
      marques.forEach((mq, i) => {
        const x = m + L * position(mq.a)
        const haut = i % 2 === 0
        ctx.fillStyle = C.or
        ctx.beginPath()
        ctx.arc(x, y, H2 * 0.05, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = alpha(C.or, 0.6)
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(x, y + (haut ? -H2 * 0.06 : H2 * 0.06))
        ctx.lineTo(x, haut ? H2 * 0.25 : H2 * 0.75)
        ctx.stroke()
        // L'étiquette reste dans le cadre, même au bord de la frise.
        ctx.font = `600 ${H2 * 0.1}px ${SANS}`
        const texte = `${fmtAnnee(mq.a)} · ${mq.nom}`
        let t = texte
        while (ctx.measureText(t).width > L * 0.42 && t.length > 6) t = t.slice(0, -2)
        if (t !== texte) t = t.trimEnd() + '…'
        const w = ctx.measureText(t).width
        const xt = Math.min(Math.max(x, m + w / 2), W - m - w / 2)
        ctx.textAlign = 'center'
        ctx.fillStyle = C.texte
        ctx.fillText(t, xt, haut ? H2 * 0.2 : H2 * 0.87)
      })
    }

    DESSINS.friseQuestion = (ctx, W, H2, d) => {
      verre(ctx, 4, 4, W - 8, H2 - 8, 32, { dense: true })
      const m = 50
      ctx.textAlign = 'left'
      ctx.fillStyle = C.or
      ctx.font = `${H2 * 0.065}px ${SANS}`
      ctx.fillText(d.sur || '', m, H2 * 0.13)
      ctx.fillStyle = C.texte
      ctx.font = `600 ${H2 * 0.095}px ${SERIF}`
      let y = paragraphe(ctx, d.titre, m, H2 * 0.29, W - 2 * m, H2 * 0.115, 3)
      if (d.lignes) {
        ctx.font = `${H2 * 0.066}px ${SANS}`
        for (const l of d.lignes) {
          ctx.fillStyle = l.ton === 'juste' ? JUSTE : C.texte
          y = paragraphe(ctx, l.texte, m, y + H2 * 0.02, W - 2 * m, H2 * 0.08, 2)
        }
      }
      if (d.texte) {
        ctx.fillStyle = d.ton === 'juste' ? JUSTE : CLAIR
        ctx.font = `${d.lignes ? 'italic ' : ''}${H2 * 0.062}px ${SERIF}`
        paragraphe(ctx, d.texte, m, y + H2 * 0.03, W - 2 * m, H2 * 0.08, d.lignes ? 3 : 6)
      }
    }

    DESSINS.friseCarte = (ctx, W, H2, d) => {
      verre(ctx, 4, 4, W - 8, H2 - 8, 30, {})
      const m = 36
      ctx.textAlign = 'left'
      ctx.fillStyle = C.or
      ctx.font = `600 ${H2 * 0.055}px ${SANS}`
      ctx.fillText(d.titre || '', m, H2 * 0.1)
      let y = H2 * 0.2
      for (const l of d.lignes || []) {
        ctx.fillStyle = C.or
        ctx.font = `600 ${H2 * 0.05}px ${SANS}`
        ctx.fillText(l.haut, m, y)
        ctx.fillStyle = C.texte
        ctx.font = `${H2 * 0.05}px ${SANS}`
        y = paragraphe(ctx, l.bas, m, y + H2 * 0.06, W - 2 * m, H2 * 0.058, 2) + H2 * 0.04
      }
      if (d.vide) {
        ctx.fillStyle = C.doux
        ctx.font = `italic ${H2 * 0.05}px ${SERIF}`
        paragraphe(ctx, d.vide, m, y, W - 2 * m, H2 * 0.065, 6)
      }
    }

    // ---- La salle

    const s = H.nouvelleSalle('frise')
    const bande = plaque(s, { w: 4.6, h: 0.8, dessin: 'friseBande', position: '0 3.2 -3.1', rotation: '10 0 0' })
    const panneau = plaque(s, { w: 2.4, h: 1.0, dessin: 'friseQuestion', position: '0 2.05 -2.5' })
    const choix = [0, 1, 2].map((k) => plaque(s, {
      w: 2.2, h: 0.2, dessin: 'choix', position: `0 ${1.37 - k * 0.25} -2.45`,
      clic: () => repondre(k),
    }))
    const action = plaque(s, { w: 0.9, h: 0.2, dessin: 'bouton', donnees: { texte: 'Commencer', plein: true }, position: '0 0.6 -2.35', rotation: '-20 0 0', clic: () => agir() })

    const gauche = surCercle(-58, 2.8, 0)
    const g = document.createElement('a-entity')
    g.setAttribute('position', gauche.position)
    g.setAttribute('rotation', gauche.rotation)
    s.appendChild(g)
    plaque(g, { w: 1.5, h: 1.3, dessin: 'friseCarte', position: '0 1.75 0', donnees: {
      titre: 'LES GRANDES PÉRIODES',
      lignes: [
        { haut: 'Antiquité · jusqu’en 476', bas: 'De l’écriture à la chute de Rome en Occident.' },
        { haut: 'Moyen Âge · 476 à 1492', bas: 'Mille ans, jusqu’à l’arrivée de Colomb en Amérique.' },
        { haut: 'Temps modernes · 1492 à 1789', bas: 'Renaissance, Réformes, monarchie absolue.' },
        { haut: 'Époque contemporaine · depuis 1789', bas: 'De la Révolution française à aujourd’hui.' },
      ],
    } })
    plaque(g, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.85 0', rotation: '-20 0 0', clic: () => allerA('hub') })

    const droite = surCercle(58, 2.8, 0)
    const dr = document.createElement('a-entity')
    dr.setAttribute('position', droite.position)
    dr.setAttribute('rotation', droite.rotation)
    s.appendChild(dr)
    const carte = plaque(dr, { w: 1.5, h: 1.3, dessin: 'friseCarte', position: '0 1.75 0' })

    let evs = []
    let mode = 'chargement' // chargement | indisponible | accueil | question | reponse | fin
    let q = null
    let ordre = [] // pour « ordre » : les choix dans l'ordre cliqué
    let rang = 0
    let vus = new Set()
    let echappes = 0

    function rafraichirCarte() {
      const l = aRetenir(evs, memoire.h, 5)
      maj(carte, {
        titre: 'À RETENIR',
        lignes: l.map((e) => ({ haut: fmtDuree(e), bas: e.nom })),
        vide: l.length ? '' : 'Rien pour l’instant. Les événements qui t’échappent viendront s’inscrire ici, avec leur date : les relire avant de partir suffit.',
      })
    }

    function montrerChoix(oui) {
      choix.forEach((el) => { el.setAttribute('visible', oui); el.dataset.clic = oui && mode === 'question' ? '1' : '' })
      rafraichirCliquables()
    }
    function montrerAction(texte, plein) {
      if (!texte) { action.setAttribute('visible', false); action.dataset.clic = ''; rafraichirCliquables(); return }
      maj(action, { texte, plein })
      action.setAttribute('visible', true)
      action.dataset.clic = '1'
      rafraichirCliquables()
    }

    async function preparer() {
      mode = 'chargement'
      maj(panneau, { sur: 'La frise', titre: 'On déplie la frise…', texte: 'Les dates viennent de Wikidata, l’encyclopédie libre de données.', lignes: null, ton: null })
      montrerChoix(false)
      montrerAction(null)
      let cache = null
      try { cache = JSON.parse(localStorage.getItem(CLE_DONNEES) || 'null') } catch (e) { cache = null }
      const valide = cache && Array.isArray(cache.evenements) && cache.evenements.length >= 10 && cache.n === EVENEMENTS.length
      if (valide && Date.now() - cache.t < TRENTE_JOURS) {
        evs = cache.evenements
      } else {
        try {
          const r = await charger((u, o) => fetch(u, o))
          if (r.manquants.length) console.info('[frise] sans date dans Wikidata :', r.manquants)
          if (r.evenements.length < 10) throw new Error('trop peu d’événements')
          evs = r.evenements
          try { localStorage.setItem(CLE_DONNEES, JSON.stringify({ t: Date.now(), n: EVENEMENTS.length, evenements: evs })) } catch (e) { /* pas de cache : on relira la prochaine fois */ }
        } catch (e) {
          console.warn('[frise] Wikidata injoignable', e)
          if (valide) evs = cache.evenements // ancien mais juste : mieux que rien
        }
      }
      rafraichirCarte()
      if (evs.length) accueil()
      else {
        mode = 'indisponible'
        maj(panneau, { sur: 'La frise', titre: 'Wikidata ne répond pas pour l’instant.', texte: 'La frise a besoin d’Internet la première fois. Tu peux réessayer, ou revenir plus tard.', lignes: null })
        montrerAction('Réessayer', true)
      }
    }

    function accueil() {
      mode = 'accueil'
      maj(bande, { marques: [] })
      const dejaVu = Object.keys(memoire.h).length > 0
      maj(panneau, {
        sur: 'La frise',
        titre: dejaVu ? 'On reprend la frise ?' : 'Remettre l’histoire dans l’ordre',
        texte: `${SERIE} questions, quelques minutes : quel événement vient en premier, dans quel ordre, en quel siècle. `
          + 'Après chaque réponse, les dates s’inscrivent sur la frise, avec le temps qui les sépare.'
          + (dejaVu ? ' Ce qui t’a échappé la dernière fois revient en premier.' : '')
          + (lisible ? '' : ' (Ton historique n’a pas pu être lu : cette séance ne sera pas enregistrée.)'),
        lignes: null,
        ton: null,
      })
      montrerAction('Commencer', true)
      montrerChoix(false)
    }

    function poser() {
      const palier = memoire.palier ? memoire.palier.niv : 1
      q = question(evs, memoire.h, palier, Math.random, vus)
      if (!q) { fin(); return }
      mode = 'question'
      ordre = []
      q.evs.forEach((e) => vus.add(e.id))
      const titre = q.type === 'ancien' ? 'Lequel est le plus ancien ?'
        : q.type === 'ordre' ? 'Remets-les dans l’ordre : touche d’abord le plus ancien.'
          : `${q.evs[0].nom} : en quel siècle ?`
      maj(panneau, { sur: `La frise · question ${rang + 1} sur ${SERIE}`, titre, texte: '', lignes: null, ton: null })
      maj(bande, { marques: [] })
      choix.forEach((el, k) => maj(el, { texte: q.choix[k], etat: '' }))
      montrerAction(null)
      montrerChoix(true)
    }

    function repondre(k) {
      if (mode !== 'question') return
      if (q.type === 'ordre') {
        if (ordre.includes(k)) return
        ordre.push(k)
        maj(choix[k], { texte: `${ordre.length} · ${q.choix[k]}`, etat: 'eteinte' })
        if (ordre.length < 2) return
        // Le dernier se place tout seul.
        const reste = [0, 1, 2].find((i) => !ordre.includes(i))
        ordre.push(reste)
      }
      mode = 'reponse'
      const res = corriger(q, q.type === 'ordre' ? ordre : k)
      const ex = explication(q)
      // On note les événements concernés : tous si c'est juste ; sinon ceux mal placés.
      if (q.type === 'ordre') {
        const mal = q.evs.filter((_, i) => !res.places[i]).map((e) => e.id)
        noter(q.evs.map((e) => e.id).filter((id) => !mal.includes(id)), mal, res.juste)
        echappes += mal.length
        choix.forEach((el, i) => maj(el, { texte: `${fmtDuree(q.evs[i])} · ${q.evs[i].nom}`, etat: res.places[i] ? 'juste' : 'fausse' }))
      } else if (q.type === 'ancien') {
        const bon = q.evs[q.juste].id
        if (res.juste) noter(q.evs.map((e) => e.id), [], true)
        else { noter([], [bon, q.evs[k].id], false); echappes += 2 }
        choix.forEach((el, i) => maj(el, { texte: `${fmtDuree(q.evs[i])} · ${q.evs[i].nom}`, etat: i === q.juste ? 'juste' : i === k ? 'fausse' : 'eteinte' }))
      } else {
        if (res.juste) noter([q.evs[0].id], [], true)
        else noter([], [q.evs[0].id], false)
        if (!res.juste) echappes++
        choix.forEach((el, i) => maj(el, { etat: i === q.juste ? 'juste' : i === k ? 'fausse' : 'eteinte' }))
      }
      const titre = res.juste ? 'Oui.' : q.type === 'ordre' ? 'Pas tout à fait. Voici l’ordre :' : q.type === 'ancien' ? `Le plus ancien : ${q.evs[q.juste].nom}.` : `C’était le ${q.choix[q.juste]}.`
      maj(panneau, {
        titre,
        lignes: ex.lignes.map((l) => ({ texte: l.texte, ton: res.juste ? 'juste' : null })),
        texte: ex.desc,
        ton: null,
      })
      maj(bande, { marques: q.evs.map((e) => ({ a: e.debut.a, nom: e.nom })) })
      rafraichirCarte()
      montrerAction(rang + 1 < SERIE ? 'Suivante' : 'Terminer', true)
      montrerChoix(true)
    }

    function fin() {
      mode = 'fin'
      maj(bande, { marques: [] })
      maj(panneau, {
        sur: 'La frise',
        titre: 'C’est assez pour aujourd’hui.',
        texte: `Tu as placé ${vus.size} événements sur la frise.`
          + (echappes ? ' Ceux qui t’ont échappé sont à droite, avec leur date : les relire une fois avant de partir suffit. Ils reviendront à ta prochaine visite.' : ' Rien ne t’a échappé cette fois.')
          + ' Les dates viennent de Wikidata.',
        lignes: null,
        ton: null,
      })
      montrerAction('Encore une série', false)
      montrerChoix(false)
    }

    function agir() {
      if (mode === 'indisponible') { if (!enCours) { enCours = true; preparer().finally(() => { enCours = false }) } }
      else if (mode === 'accueil' || mode === 'fin') {
        rang = 0
        vus = new Set()
        echappes = 0
        poser()
      } else if (mode === 'reponse') {
        rang++
        if (rang < SERIE) poser()
        else fin()
      }
    }

    let enCours = false
    s.addEventListener('entree-salle', () => {
      if (!evs.length && !enCours) { enCours = true; preparer().finally(() => { enCours = false }) }
      else if (mode === 'fin') accueil()
    })
    rafraichirCarte()
    maj(panneau, { sur: 'La frise', titre: 'Remettre l’histoire dans l’ordre', texte: '' })
    return s
  })
})(typeof window !== 'undefined' ? window : globalThis)
