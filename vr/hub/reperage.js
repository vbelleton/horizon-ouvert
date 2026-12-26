/* Repérage : où sont mes lacunes en culture générale ?
 *
 * Un parcours court qui monte, domaine par domaine : une question de fin de
 * collège, puis, si elle est sue, une du niveau bac, puis une au-delà. On
 * s'arrête dans un domaine à la première question manquée. Six domaines, au
 * plus 18 questions, environ 5 minutes. Un bouton « Je ne sais pas » évite de
 * répondre au hasard : un repère n'a de valeur que s'il est honnête.
 *
 * Ce qu'on emporte : deux domaines où creuser, et les notions manquées, qui
 * reviennent dans Apprendre et font la leçon du jour de la Classe. Pas de
 * score, pas de note globale : un niveau par domaine, dit en mots.
 *
 * Logique pure dans window.REPERAGE (testée dans tests/unit/reperage.spec.ts),
 * salle construite par le Hub au démarrage (window.HUB_SALLES).
 */
;(function (racine) {
  'use strict'

  const CLE = 'horizon-ouvert.reperage.v1'
  const NIVEAUX = [
    'Les bases du collège à revoir',
    'Niveau collège acquis',
    'Niveau bac acquis',
    'Au-delà du bac',
  ]

  const vide = () => ({ debut: null, fin: null, domaines: {}, manquees: [] })

  // La question suivante du parcours, ou null s'il est terminé. Les domaines
  // sont pris dans l'ordre de la banque ; dans un domaine, une question du
  // niveau suivant, jamais déjà posée dans ce repérage.
  function suivante(etat, banque, hasard) {
    const h = hasard || Math.random
    for (const d of banque.domaines) {
      const ed = etat.domaines[d.id] || { niveau: 0, fini: false, vues: [] }
      if (ed.fini) continue
      const niveau = ed.niveau + 1
      const possibles = banque.questions.filter((q) => q.d === d.id && q.n === niveau && !ed.vues.includes(q.id))
      if (!possibles.length) continue
      return possibles[Math.floor(h() * possibles.length) % possibles.length]
    }
    return null
  }

  // L'état après une réponse : 'juste', 'fausse' ou 'nsp' (je ne sais pas).
  // Ne modifie pas l'état reçu.
  function apres(etat, q, reponse, maintenant) {
    const e = JSON.parse(JSON.stringify(etat))
    const ed = e.domaines[q.d] || { niveau: 0, fini: false, vues: [] }
    ed.vues.push(q.id)
    if (reponse === 'juste') {
      ed.niveau = Math.max(ed.niveau, q.n)
      if (q.n >= 3) ed.fini = true
    } else {
      ed.fini = true
      if (!e.manquees.includes(q.id)) e.manquees.push(q.id)
    }
    e.domaines[q.d] = ed
    if (!e.debut) e.debut = maintenant || Date.now()
    return e
  }

  // Un domaine sans question du niveau suivant est fini aussi.
  function termine(etat, banque) {
    return suivante(etat, banque, () => 0) === null
  }

  // Le bilan, domaine par domaine, en mots. `aTravailler` : les deux domaines
  // finis au niveau le plus bas (ceux qui ont une question manquée).
  function bilan(etat, banque) {
    const lignes = banque.domaines.map((d) => {
      const ed = etat.domaines[d.id]
      if (!ed || !ed.vues.length) return { id: d.id, nom: d.nom, niveau: null, etat: 'À repérer' }
      if (!ed.fini) return { id: d.id, nom: d.nom, niveau: ed.niveau, etat: 'En cours' }
      return { id: d.id, nom: d.nom, niveau: ed.niveau, etat: NIVEAUX[ed.niveau] }
    })
    const manque = new Set(etat.manquees.map((id) => (banque.questions.find((q) => q.id === id) || {}).d))
    const aTravailler = lignes
      .filter((l) => l.niveau !== null && manque.has(l.id) && etat.domaines[l.id].fini)
      .sort((a, b) => a.niveau - b.niveau)
      .slice(0, 2)
    return { lignes, aTravailler }
  }

  // La leçon du jour de la Classe : une notion à combler, puis une question
  // du même domaine pour pratiquer. On part des notions manquées (repérage
  // d'abord, puis questions ratées dans Apprendre et pas encore réussies),
  // une par jour, en tournant. Sans lacune connue : le savoir du jour.
  // `jour` : un numéro de jour local ; `derniere(id)` : dernière réponse dans
  // Apprendre ({ ok }) ou null.
  function lecon(etat, banque, derniere, jour, hasard) {
    const parId = new Map(banque.questions.map((q) => [q.id, q]))
    const encore = (id) => { const r = derniere(id); return !r || !r.ok }
    const lacunes = []
    for (const id of (etat && etat.manquees) || []) if (parId.has(id) && encore(id)) lacunes.push(id)
    for (const q of banque.questions) if (!lacunes.includes(q.id) && derniere(q.id) && !derniere(q.id).ok) lacunes.push(q.id)
    const source = lacunes.length ? 'lacune' : 'savoir'
    const liste = lacunes.length ? lacunes : banque.questions.map((q) => q.id)
    if (!liste.length) return null
    const pas = lacunes.length ? 1 : 7 // un pas premier avec la banque : tout avant de revoir
    const notion = parId.get(liste[(((jour * pas) % liste.length) + liste.length) % liste.length])
    // Pratiquer : une autre question du même domaine, du niveau le plus proche,
    // de préférence pas encore réussie.
    const autres = banque.questions.filter((q) => q.d === notion.d && q.id !== notion.id)
    const ecart = (q) => Math.abs(q.n - notion.n) * 2 + (derniere(q.id) && derniere(q.id).ok ? 1 : 0)
    const meilleur = Math.min(...autres.map(ecart))
    const proches = autres.filter((q) => ecart(q) === meilleur)
    const h = hasard || Math.random
    const pratique = proches.length ? proches[Math.floor(h() * proches.length) % proches.length] : null
    return { notion, pratique, source }
  }

  function lire(stockage) {
    try {
      const brut = (stockage || racine.localStorage).getItem(CLE)
      if (!brut) return { etat: vide(), lisible: true }
      const e = JSON.parse(brut)
      if (!e || typeof e.domaines !== 'object' || !Array.isArray(e.manquees)) throw new Error('format')
      return { etat: e, lisible: true }
    } catch (err) {
      return { etat: vide(), lisible: false }
    }
  }

  racine.REPERAGE = { CLE, NIVEAUX, vide, suivante, apres, termine, bilan, lecon, lire }

  if (typeof document === 'undefined') return

  racine.HUB_SALLES = (racine.HUB_SALLES || []).concat(function construireReperage(H) {
    const { C, SANS, DESSINS, rect, paragraphe, plaque, maj, surCercle, nouvelleSalle, allerA, rafraichirCliquables } = H
    const S = H.savoirs
    if (!S || !S.banque.questions.length) return
    const banque = S.banque
    const T = racine.HUB_THEME || {}
    const verre = T.verre || ((ctx, x, y, w, h, r) => rect(ctx, x, y, w, h, r, 'rgba(14,20,40,0.9)', null))
    H.ciels.reperage = () => H.ciel((T.CIELS && T.CIELS.apprendre) || [[0, '#0B1020'], [1, '#04060D']])

    let { etat, lisible } = lire()
    if (!lisible) console.warn('[reperage] repérage illisible, il ne sera pas modifié')
    function enregistrer() {
      if (!lisible) return
      try { localStorage.setItem(CLE, JSON.stringify(etat)) } catch (e) { /* stockage indisponible : la séance continue */ }
    }

    DESSINS.reperagePanneau = (ctx, W, H2, d) => {
      verre(ctx, 4, 4, W - 8, H2 - 8, 30, { dense: true })
      const m = 50
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillStyle = C.or
      ctx.font = `500 ${H2 * 0.06}px ${SANS}`
      ctx.fillText(d.sur || '', m, H2 * 0.13)
      ctx.fillStyle = C.texte
      ctx.font = `600 ${H2 * 0.09}px ${SANS}`
      const y = paragraphe(ctx, d.titre || '', m, H2 * 0.29, W - 2 * m, H2 * 0.11, 3)
      if (d.texte) {
        ctx.fillStyle = d.ton === 'juste' ? C.juste : C.clair
        ctx.font = `${H2 * 0.064}px ${SANS}`
        paragraphe(ctx, d.texte, m, y + H2 * 0.03, W - 2 * m, H2 * 0.085, 6)
      }
    }

    DESSINS.reperageCarte = (ctx, W, H2, d) => {
      verre(ctx, 4, 4, W - 8, H2 - 8, 30)
      const m = 36
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillStyle = C.or
      ctx.font = `600 ${H2 * 0.05}px ${SANS}`
      ;(T.capitales || ((c, t, x, y) => c.fillText(t.toUpperCase(), x, y)))(ctx, 'Mon repère', m, H2 * 0.1)
      const lignes = d.lignes || []
      const pas = (H2 * 0.84) / Math.max(lignes.length, 1)
      lignes.forEach((l, i) => {
        const y = H2 * 0.2 + i * pas
        ctx.fillStyle = C.texte
        ctx.font = `600 ${H2 * 0.052}px ${SANS}`
        ctx.fillText(l.nom, m, y)
        ctx.font = `${H2 * 0.044}px ${SANS}`
        // L'or désigne ce qui demande le regard : les domaines à travailler.
        ctx.fillStyle = (d.aTravailler || []).includes(l.id) ? C.or : l.niveau === null ? C.eteint : C.doux
        ctx.fillText(l.etat, m, y + H2 * 0.056)
      })
    }

    const s = nouvelleSalle('reperage')
    const panneau = plaque(s, { w: 2.4, h: 1.0, dessin: 'reperagePanneau', position: '0 2.05 -2.5' })
    const choix = [0, 1, 2].map((k) => plaque(s, {
      w: 2.2, h: 0.2, dessin: 'choix', position: `0 ${1.37 - k * 0.25} -2.45`,
      clic: () => repondre(k),
    }))
    const nsp = plaque(s, { w: 0.9, h: 0.17, dessin: 'bouton', donnees: { texte: 'Je ne sais pas' }, position: '0 0.6 -2.35', rotation: '-20 0 0', clic: () => repondre(-1) })
    const action = plaque(s, { w: 1.1, h: 0.2, dessin: 'bouton', donnees: { texte: 'Commencer', plein: true }, position: '0 0.6 -2.35', rotation: '-20 0 0', clic: () => agir() })
    const refaire = plaque(s, { w: 1.1, h: 0.17, dessin: 'bouton', donnees: { texte: 'Refaire le repérage' }, position: '0 0.36 -2.2', rotation: '-25 0 0', clic: () => recommencer() })

    const gauche = surCercle(-58, 2.8, 0)
    const g = document.createElement('a-entity')
    g.setAttribute('position', gauche.position)
    g.setAttribute('rotation', gauche.rotation)
    s.appendChild(g)
    plaque(g, { w: 1.5, h: 0.9, dessin: 'texte', donnees: { titre: 'Pourquoi ce repérage', texte: 'Pour savoir où creuser, pas pour se noter. Une question manquée n’est pas une faute : c’est une piste.' }, position: '0 1.9 0' })
    plaque(g, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.95 0', rotation: '-20 0 0', clic: () => allerA('hub') })

    const droite = surCercle(58, 2.8, 0)
    const dr = document.createElement('a-entity')
    dr.setAttribute('position', droite.position)
    dr.setAttribute('rotation', droite.rotation)
    s.appendChild(dr)
    const carte = plaque(dr, { w: 1.5, h: 1.3, dessin: 'reperageCarte', donnees: {}, position: '0 1.75 0' })

    let mode = 'accueil' // accueil | question | reponse | fin
    let q = null
    let ordre = []

    function montrer(el, oui) { el.setAttribute('visible', oui); el.dataset.clic = oui ? '1' : '' }
    function montrerChoix(oui, cliquables) {
      choix.forEach((el) => { el.setAttribute('visible', oui); el.dataset.clic = oui && cliquables ? '1' : '' })
    }
    function majCarte() { const b = bilan(etat, banque); maj(carte, { lignes: b.lignes, aTravailler: b.aTravailler.map((l) => l.id) }) }

    function nomsATravailler() {
      const b = bilan(etat, banque)
      return b.aTravailler.map((l) => `${l.nom} (${l.etat.toLowerCase()})`)
    }

    function accueil() {
      mode = termine(etat, banque) && etat.debut ? 'fin' : 'accueil'
      if (mode === 'fin') return fin()
      const commence = !!etat.debut
      maj(panneau, {
        sur: 'Repérage',
        titre: commence ? 'On reprend le repérage là où tu l’avais laissé.' : 'Où sont mes lacunes en culture générale ?',
        texte: (commence ? '' : 'Six domaines. Dans chacun, on monte d’un niveau tant que tu sais : fin de collège, bac, au-delà. Au plus 18 questions, environ 5 minutes. ')
          + 'Si tu ne sais pas, dis-le : le repère n’en sera que plus juste.'
          + (lisible ? '' : ' (Ton repérage précédent n’a pas pu être lu : celui-ci ne sera pas enregistré.)'),
      })
      maj(action, { texte: commence ? 'Continuer' : 'Commencer', plein: true })
      montrer(action, true); montrer(nsp, false); montrer(refaire, false)
      montrerChoix(false)
      majCarte()
      rafraichirCliquables()
    }

    function poser() {
      q = suivante(etat, banque)
      if (!q) return fin()
      mode = 'question'
      ordre = [0, 1, 2].sort(() => Math.random() - 0.5)
      const niv = ['', 'fin de collège', 'niveau bac', 'au-delà du bac'][q.n]
      maj(panneau, { sur: `${S.NOMS[q.d] || ''} · ${niv}`, titre: q.q, texte: '', ton: null })
      choix.forEach((el, k) => maj(el, { texte: q.r[ordre[k]], etat: '' }))
      montrerChoix(true, true)
      montrer(nsp, true); montrer(action, false); montrer(refaire, false)
      rafraichirCliquables()
    }

    function repondre(k) {
      if (mode !== 'question') return
      mode = 'reponse'
      const juste = k >= 0 && ordre[k] === 0
      etat = apres(etat, q, k < 0 ? 'nsp' : juste ? 'juste' : 'fausse')
      enregistrer()
      // La réponse compte aussi dans Apprendre : une notion manquée y reviendra.
      S.noter(q.id, juste)
      choix.forEach((el, i) => maj(el, { etat: ordre[i] === 0 ? 'juste' : i === k ? 'fausse' : 'eteinte' }))
      maj(panneau, {
        titre: juste ? 'Oui.' : k < 0 ? `Réponse : ${q.r[0]}.` : `C’était : ${q.r[0]}.`,
        texte: q.e + (juste ? '' : ' On passe au domaine suivant.'),
        ton: juste ? 'juste' : null,
      })
      majCarte()
      montrerChoix(true, false)
      montrer(nsp, false)
      maj(action, { texte: termine(etat, banque) ? 'Voir mon repère' : 'Suivante', plein: true })
      montrer(action, true)
      rafraichirCliquables()
    }

    function fin() {
      mode = 'fin'
      if (!etat.fin && lisible) { etat.fin = Date.now(); enregistrer() }
      const noms = nomsATravailler()
      maj(panneau, {
        sur: 'Repérage',
        titre: 'C’est assez pour aujourd’hui.',
        texte: (noms.length
          ? `Ce qui mérite ton attention : ${noms.join(' et ')}.`
          : 'Aucune lacune repérée sur ce parcours. Le savoir du jour et la frise t’attendent pour aller plus loin.')
          + (etat.manquees.length ? ` Les ${etat.manquees.length > 1 ? etat.manquees.length + ' notions manquées reviendront' : 'notion manquée reviendra'} dans Apprendre, et la Classe en fera sa leçon du jour.` : ''),
        ton: null,
      })
      montrerChoix(false); montrer(nsp, false)
      maj(action, { texte: '✎  Aller en classe', plein: true })
      montrer(action, true)
      montrer(refaire, true)
      majCarte()
      rafraichirCliquables()
    }

    function recommencer() {
      etat = vide()
      enregistrer()
      accueil()
    }

    function agir() {
      if (mode === 'accueil' || mode === 'reponse') poser()
      else if (mode === 'fin') allerA('classe')
    }

    s.addEventListener('entree-salle', () => {
      // Relire : Apprendre ou un autre onglet ont pu changer les choses.
      const lu = lire()
      if (lu.lisible) { etat = lu.etat; lisible = true }
      if (mode !== 'question' && mode !== 'reponse') accueil()
    })
    accueil()
    return s
  })
})(typeof window !== 'undefined' ? window : globalThis)
