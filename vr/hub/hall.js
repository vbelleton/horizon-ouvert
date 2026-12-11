/* Le hall : « Que mérite mon attention aujourd'hui ? »
 *
 * Un pupitre devant soi, quatre colonnes, deux choses au plus par colonne :
 *   Nouveau     ce qui est arrivé depuis la dernière visite ;
 *   En cours    ce qui a été commencé et peut être repris ;
 *   En attente  ce qui attend sans urgence (et peut continuer d'attendre) ;
 *   Mon cap     ce qui compte, d'après la roue des 7 domaines.
 * Chaque chose ouvre la salle qui la traite. En bas, une phrase qui donne la
 * permission de s'arrêter : on choisit une chose, le reste peut attendre.
 *
 * Pas de compteur, pas de score, pas de série : seulement des noms et une
 * phrase d'explication. composer() est pure (testée dans tests/unit/hall.spec.ts) ;
 * construire() dessine le pupitre avec les outils que lui passe hub.js.
 *
 * Fichier sans dépendance, chargé tel quel par le Hub et par les tests unitaires.
 */
;(function (racine) {
  'use strict'

  const PAR_COLONNE = 2

  // etat = {
  //   titresNeufs: nombre de titres pas encore vus, ou null si le journal ne répond pas,
  //   savoir: { domaine } | null (le savoir du jour d'Apprendre),
  //   apprendre: [{ nom, etat: 'À découvrir' | 'À consolider' | 'Solide' }],
  //   exercer: [{ nom, etat: { niv, suite } | null }] dans l'ordre du programme,
  //   paliers: nombre de paliers de S'exercer,
  //   domaines: [{ nom, q }], notes: { [nom]: { imp, sat } },
  //   jour: numéro du jour (pour varier ce qui attend d'un jour à l'autre),
  // }
  function composer(etat) {
    const e = Object.assign({ titresNeufs: null, savoir: null, apprendre: [], exercer: [], paliers: 5, domaines: [], notes: {}, jour: 0 }, etat || {})
    const tourner = (liste) => (liste.length ? liste[((e.jour % liste.length) + liste.length) % liste.length] : null)

    // Nouveau
    const nouveau = []
    if (e.titresNeufs === null) nouveau.push({ titre: 'Les titres du moment', detail: 'Le journal du jour, en quelques minutes.', salle: 'actualites' })
    else if (e.titresNeufs > 0) nouveau.push({ titre: 'Des titres neufs', detail: 'Le journal a bougé depuis ta dernière visite.', salle: 'actualites' })
    if (e.savoir) nouveau.push({ titre: 'Le savoir du jour', detail: e.savoir.domaine ? `En ${e.savoir.domaine}, une chose à retenir.` : 'Une chose à retenir aujourd’hui.', salle: 'apprendre' })

    // En cours : ce qui a résisté d'abord, puis le palier le plus bas pas encore au sommet.
    const enCours = []
    const aConsolider = e.apprendre.find((d) => d.etat === 'À consolider')
    if (aConsolider) enCours.push({ titre: aConsolider.nom, detail: 'À consolider : les questions manquées reviennent dans Apprendre.', salle: 'apprendre' })
    const commencees = e.exercer.filter((c) => c.etat && c.etat.niv < e.paliers)
    const reprise = commencees.find((c) => c.etat.suite < 0) ||
      commencees.slice().sort((a, b) => a.etat.niv - b.etat.niv)[0]
    if (reprise) enCours.push({ titre: reprise.nom, detail: 'Reprendre là où tu t’es arrêté, dans S’exercer.', salle: 'exercer' })

    // En attente : une chose pas encore abordée de chaque côté, qui change avec les jours.
    const enAttente = []
    const decouvrir = tourner(e.apprendre.filter((d) => d.etat === 'À découvrir'))
    if (decouvrir) enAttente.push({ titre: decouvrir.nom, detail: 'Pas encore abordé. Ça peut attendre.', salle: 'apprendre' })
    const jamais = e.exercer.find((c) => !c.etat)
    if (jamais) enAttente.push({ titre: jamais.nom, detail: 'Jamais essayé. Ça peut attendre aussi.', salle: 'exercer' })

    // Mon cap : l'écart de la roue (important et peu nourri), sinon de quoi la remplir.
    const cap = []
    const n = (d) => e.notes[d.nom] || {}
    const ecart = e.domaines.find((d) => n(d).imp >= 4 && n(d).sat && n(d).sat <= 2)
    const roueRemplie = e.domaines.some((d) => n(d).imp && n(d).sat)
    if (ecart) cap.push({ titre: ecart.nom, detail: `Important pour toi, et peu nourri. ${ecart.q}`, salle: 'domaines' })
    else if (roueRemplie) cap.push({ titre: 'Garder ce qui va', detail: 'Aucun écart notable dans ta roue des 7 domaines.', salle: 'domaines' })
    else cap.push({ titre: 'Ta roue des 7 domaines', detail: 'Pas encore de notes : une minute pour voir ce qui compte.', salle: 'domaines' })
    cap.push({ titre: 'Monter au Cap', detail: 'Une question pour se remettre d’aplomb.', salle: 'cap' })

    return [
      { id: 'nouveau', nom: 'Nouveau', signe: '✦', choses: nouveau.slice(0, PAR_COLONNE), vide: 'Rien de neuf : tu es à jour.' },
      { id: 'encours', nom: 'En cours', signe: '◔', choses: enCours.slice(0, PAR_COLONNE), vide: 'Rien de commencé. C’est très bien aussi.' },
      { id: 'attente', nom: 'En attente', signe: '◷', choses: enAttente.slice(0, PAR_COLONNE), vide: 'Rien n’attend après toi.' },
      { id: 'cap', nom: 'Mon cap', signe: '➶', choses: cap.slice(0, PAR_COLONNE), vide: '' },
    ]
  }

  // ---- Le pupitre ------------------------------------------------------------------
  //
  // o = { plaque, maj, DESSINS, C, SANS, SERIF, T, paragraphe, allerA, etat(), titresNeufs() }
  // T = le thème (theme.js) : verre dépoli, capitales. Cyan = ce qui se touche, or = ce qui compte.

  function construire(salle, o) {
    const { plaque, maj, DESSINS, C, SANS, SERIF, T, paragraphe } = o

    // Un verre dépoli sous les quatre colonnes : le calme d'une seule surface.
    DESSINS.hallFond = (ctx, W, H) => {
      T.verre(ctx, 2, 2, W - 4, H - 4, 40, { leger: true })
    }

    DESSINS.hallTitre = (ctx, W, H) => {
      ctx.textAlign = 'center'
      ctx.fillStyle = C.texte
      ctx.font = `600 ${H * 0.5}px ${SERIF}`
      ctx.fillText('Que mérite mon attention aujourd’hui ?', W / 2, H * 0.64)
    }

    DESSINS.hallColonne = (ctx, W, H, d) => {
      ctx.textAlign = 'left'
      ctx.fillStyle = C.or
      ctx.font = `600 ${H * 0.46}px ${SANS}`
      T.capitales(ctx, `${d.signe}  ${d.nom}`, 10, H * 0.6)
      ctx.fillRect(10, H * 0.84, W - 20, 2)
    }

    DESSINS.hallChose = (ctx, W, H, d) => {
      const m = 22
      ctx.textAlign = 'left'
      if (d.vide) {
        ctx.fillStyle = C.doux
        ctx.font = `italic ${H * 0.13}px ${SERIF}`
        paragraphe(ctx, d.vide, m, H * 0.3, W - 2 * m, H * 0.16, 3)
        return
      }
      T.verre(ctx, 4, 4, W - 8, H - 8, H * 0.14, { accent: C.cyan })
      // Un nom long rétrécit un peu, puis passe sur deux lignes ; jamais coupé.
      ctx.fillStyle = C.texte
      const largeurTitre = W - 2 * m - 24
      let t = H * 0.15
      ctx.font = `600 ${t}px ${SERIF}`
      while (ctx.measureText(d.titre).width > largeurTitre && t > H * 0.12) { t *= 0.95; ctx.font = `600 ${t}px ${SERIF}` }
      const y = paragraphe(ctx, d.titre, m, H * 0.26, largeurTitre, t * 1.1, 2)
      ctx.fillStyle = C.doux
      ctx.font = `${H * 0.11}px ${SANS}`
      paragraphe(ctx, d.detail, m, y + H * 0.06, W - 2 * m, H * 0.14, y > H * 0.45 ? 2 : 3)
      ctx.fillStyle = C.cyan
      ctx.textAlign = 'right'
      ctx.font = `600 ${H * 0.13}px ${SANS}`
      ctx.fillText('▸', W - m, H * 0.26)
    }

    DESSINS.hallFin = (ctx, W, H) => {
      ctx.textAlign = 'center'
      ctx.fillStyle = C.doux
      ctx.font = `italic ${H * 0.5}px ${SERIF}`
      ctx.fillText('Choisis une chose. Le reste peut attendre.', W / 2, H * 0.62)
    }

    // Un pupitre incliné devant soi, sous le regard : on baisse les yeux pour le lire.
    const g = document.createElement('a-entity')
    // Assez bas et assez près pour ne pas cacher les étiquettes des portails derrière.
    g.setAttribute('position', '0 0.62 -1.45')
    g.setAttribute('rotation', '-50 0 0')
    // Le panneau s'attrape (gâchette latérale au casque, clic maintenu à l'ordinateur)
    // et reste là où on le pose.
    g.setAttribute('attrapable', 'id: hall')
    salle.appendChild(g)

    const LARGEUR = 0.62
    const PAS = 0.66
    const fond = plaque(g, { w: 2.78, h: 1.2, dessin: 'hallFond', position: '0 0.22 -0.01' })
    fond.dataset.poignee = '1'
    plaque(g, { w: 2.6, h: 0.14, dessin: 'hallTitre', position: '0 0.72 0' })
    const vide = composer({})
    const colonnes = vide.map((col, i) => {
      const x = (i - (vide.length - 1) / 2) * PAS
      plaque(g, { w: LARGEUR, h: 0.12, dessin: 'hallColonne', position: `${x} 0.57 0`, donnees: col })
      const cases = []
      for (let k = 0; k < PAR_COLONNE; k++) {
        const el = plaque(g, {
          w: LARGEUR, h: 0.34, dessin: 'hallChose', position: `${x} ${0.32 - k * 0.37} 0`, donnees: { vide: '' },
          clic: () => { if (el.donnees.salle) o.allerA(el.donnees.salle) },
        })
        cases.push(el)
      }
      return cases
    })
    plaque(g, { w: 2.4, h: 0.09, dessin: 'hallFin', position: '0 -0.29 0' })

    function poser(cols) {
      cols.forEach((col, i) => {
        colonnes[i].forEach((el, k) => {
          const chose = col.choses[k]
          const montrer = chose || (k === 0 && col.vide)
          el.setAttribute('visible', !!montrer)
          el.dataset.clic = chose ? '1' : ''
          if (!chose) el.classList.remove('cliquable')
          maj(el, chose ? Object.assign({ vide: '' }, chose) : { vide: montrer ? col.vide : '', salle: '' })
        })
      })
    }

    let dernierEtat = {}
    function rafraichir(titresNeufs) {
      dernierEtat = Object.assign(o.etat(), { titresNeufs })
      poser(composer(dernierEtat))
    }

    salle.addEventListener('entree-salle', () => {
      // D'abord sans le journal (il peut tarder), puis avec.
      rafraichir(null)
      Promise.resolve(o.titresNeufs()).then((n) => {
        if (n === null || n === dernierEtat.titresNeufs) return
        rafraichir(n)
        // La case de « Nouveau » a pu changer d'état : on rafraîchit ce qui se clique.
        if (salle.getAttribute('visible')) colonnes[0].forEach((el) => el.classList.toggle('cliquable', el.dataset.clic === '1'))
      }, () => {})
    })
  }

  racine.HALL = { composer, construire, PAR_COLONNE }
})(typeof window !== 'undefined' ? window : globalThis)
