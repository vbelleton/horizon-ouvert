/* La salle Carrière : un lieu pour réfléchir à son travail, une question à la fois.
 *
 * Pas de score, pas de série : on lit une question, on la garde un moment, on
 * passe à la suivante. Celles qui parlent, on les « garde » : elles restent dans
 * ce navigateur et reviennent à la visite suivante. Ce qu'on emporte, c'est une
 * question pour la suite. Une fin claire : « C’est assez pour aujourd’hui. »
 *
 * Construite par le Hub au démarrage (window.HUB_SALLES), avec ses outils.
 */
;(function (racine) {
  'use strict'

  // Les questions, dans l'ordre. Chacune ouvre une piste, sans réponse attendue.
  const QUESTIONS = [
    { titre: 'Qu’est-ce qui, dans ton travail, te fait perdre du temps sans que tu le voies ?', texte: 'Pas une liste de tâches : ce qui revient, semaine après semaine.' },
    { titre: 'Quelle activité te donne de l’énergie, même quand elle est difficile ?', texte: 'Ce qui te fait oublier l’heure, ou ce qui te tient quand tout le reste pèse.' },
    { titre: 'Qu’aimerais-tu savoir faire dans trois ans que tu ne sais pas faire aujourd’hui ?', texte: 'Une compétence, un domaine, une manière de travailler.' },
    { titre: 'Si ton poste disparaissait demain, quelles compétences emporterais-tu avec toi ?', texte: 'Ce que tu sais faire, et que personne ne t’a demandé de prouver.' },
    { titre: 'Qu’est-ce que tu ne veux plus faire, même si tu le fais bien ?', texte: 'Le bien-fait qui use. Le savoir-faire dont tu n’as plus envie.' },
    { titre: 'Quelle petite étape pourrait-on faire cette semaine, sans rien décider du reste ?', texte: 'Un rendez-vous, une lecture, une conversation. Une seule.' },
  ]

  racine.HUB_SALLES = (racine.HUB_SALLES || []).concat(function construireCarriere(H) {
    const { C, SANS, DESSINS, rect, paragraphe, plaque, maj, nouvelleSalle, allerA, rafraichirCliquables } = H
    const T = racine.HUB_THEME || {}
    const verre = T.verre || ((ctx, x, y, w, h, r) => rect(ctx, x, y, w, h, r, 'rgba(14,20,40,0.9)', null))
    H.ciels.carriere = () => H.ciel((T.CIELS && T.CIELS.apprendre) || [[0, '#0B1020'], [1, '#04060D']])

    // Le panneau : une question, son commentaire, et ce qui se passe ensuite.
    DESSINS.carrierePanneau = (ctx, W, H2, d) => {
      verre(ctx, 4, 4, W - 8, H2 - 8, 26, { accent: C.or })
      const m = 46
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillStyle = C.or
      ctx.font = `600 ${H2 * 0.09}px ${SANS}`
      ctx.fillText((d.sur || '').toUpperCase(), m, H2 * 0.16)
      ctx.fillStyle = C.texte
      ctx.font = `600 ${H2 * 0.105}px ${SANS}`
      let y = paragraphe(ctx, d.titre || '', m, H2 * 0.34, W - 2 * m, H2 * 0.13, 3)
      if (d.texte) {
        ctx.fillStyle = C.doux
        ctx.font = `${H2 * 0.075}px ${SANS}`
        paragraphe(ctx, d.texte, m, y + H2 * 0.06, W - 2 * m, H2 * 0.095, 3)
      }
    }

    // Les questions gardées : { gardees: { rang: horodatage } }. Jamais écrasées
    // si on n'a pas réussi à les lire.
    const CLE = 'horizon-ouvert.carriere.v1'
    let memoire = { gardees: {} }
    let lisible = true
    try {
      const brut = localStorage.getItem(CLE)
      if (brut) memoire = JSON.parse(brut)
      if (!memoire || typeof memoire.gardees !== 'object' || !memoire.gardees) throw new Error('format')
    } catch (e) {
      lisible = false
      memoire = { gardees: {} }
      console.warn('[carriere] questions gardées illisibles, elles ne seront pas modifiées', e)
    }
    function enregistrer() {
      if (!lisible) return
      try { localStorage.setItem(CLE, JSON.stringify(memoire)) } catch (e) { /* stockage indisponible : la séance continue */ }
    }
    const gardee = (i) => Object.prototype.hasOwnProperty.call(memoire.gardees, i)
    // La plus récemment gardée, ou null.
    function derniereGardee() {
      let meilleure = null
      for (const [i, t] of Object.entries(memoire.gardees)) {
        if (QUESTIONS[i] && (!meilleure || t > meilleure.t)) meilleure = { i: Number(i), t }
      }
      return meilleure ? QUESTIONS[meilleure.i] : null
    }

    const s = nouvelleSalle('carriere')
    const panneau = plaque(s, { w: 2.6, h: 1.25, dessin: 'carrierePanneau', position: '0 2.05 -2.5' })
    const action = plaque(s, { w: 1.1, h: 0.2, dessin: 'bouton', donnees: { texte: 'Commencer', plein: true }, position: '0 0.7 -2.35', rotation: '-20 0 0', clic: () => agir() })
    const garder = plaque(s, { w: 1.1, h: 0.2, dessin: 'bouton', donnees: { texte: 'Garder cette question' }, position: '0 0.98 -2.4', rotation: '-15 0 0', clic: () => basculerGarde() })
    plaque(s, { w: 0.9, h: 0.2, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '-1.25 0.62 -2.2', rotation: '-20 25 0', clic: () => allerA('hub') })

    let rang = -1 // -1 : accueil ; 0..n-1 : questions ; n : fin
    function montrerGarder(oui) {
      garder.setAttribute('visible', oui)
      garder.dataset.clic = oui ? '1' : ''
    }
    function basculerGarde() {
      if (rang < 0 || rang >= QUESTIONS.length) return
      if (gardee(rang)) delete memoire.gardees[rang]
      else memoire.gardees[rang] = Date.now()
      enregistrer()
      montrer()
    }
    function montrer() {
      if (rang < 0) {
        const avant = derniereGardee()
        maj(panneau, {
          sur: 'Carrière',
          titre: avant ? 'La dernière fois, tu as gardé celle-ci :' : 'Réfléchir à son travail, une question à la fois.',
          texte: avant ? '« ' + avant.titre + ' » Qu’en penses-tu aujourd’hui ?' : 'Pas de réponse à donner, ni de score. Tu lis, tu prends un moment, et tu gardes les questions qui te parlent.',
        })
        maj(action, { texte: 'Commencer' })
        montrerGarder(false)
      } else if (rang < QUESTIONS.length) {
        const q = QUESTIONS[rang]
        const g = gardee(rang)
        maj(panneau, { sur: `Question ${rang + 1} sur ${QUESTIONS.length}` + (g ? ' · gardée' : ''), titre: q.titre, texte: q.texte })
        maj(action, { texte: rang + 1 < QUESTIONS.length ? 'Question suivante' : 'Terminer' })
        maj(garder, { texte: g ? '✓  Gardée' : 'Garder cette question', plein: false })
        montrerGarder(true)
      } else {
        // La fin : une seule question à emporter, rien d'autre. La dernière
        // gardée, sinon la petite étape de la semaine.
        const q = derniereGardee() || QUESTIONS[QUESTIONS.length - 1]
        maj(panneau, { sur: 'Carrière', titre: 'C’est assez pour aujourd’hui.', texte: 'Emporte celle-ci avec toi : ' + q.titre })
        maj(action, { texte: 'Recommencer' })
        montrerGarder(false)
      }
      rafraichirCliquables()
    }
    function agir() {
      if (rang >= QUESTIONS.length) rang = -1
      else rang += 1
      if (rang === -1) rang = 0
      montrer()
    }
    s.addEventListener('entree-salle', () => { rang = -1; montrer() })
    montrer()
    return s
  })
})(typeof window !== 'undefined' ? window : globalThis)
