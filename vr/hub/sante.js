/* Santé : un questionnaire de 10 secondes.
 *
 * Trois questions, trois réponses chacune, rien de présélectionné (un défaut ne
 * devient jamais une donnée). Pas de courbe, pas de série, pas de score : une
 * seule phrase revient, et seulement quand quelque chose se répète sur la
 * semaine, avec la décision qu'elle éclaire (se coucher plus tôt, alléger,
 * consulter). Sinon : « C'est tout pour aujourd'hui. »
 *
 * Les réponses restent dans ce navigateur (horizon-ouvert.sante.v1), 60 jours
 * au plus. Logique pure dans window.SANTE (tests/unit/sante.spec.ts), salle
 * construite par le Hub au démarrage (window.HUB_SALLES).
 */
;(function (racine) {
  'use strict'

  const CLE = 'horizon-ouvert.sante.v1'
  const GARDER_JOURS = 60

  const QUESTIONS = [
    { id: 'sommeil', titre: 'Cette nuit, ton sommeil ?', reponses: ['Court', 'Correct', 'Bon'] },
    { id: 'energie', titre: 'Ton énergie, ce matin ?', reponses: ['Basse', 'Moyenne', 'Bonne'] },
    { id: 'corps', titre: 'Ton corps, aujourd’hui ?', reponses: ['Une douleur', 'Une gêne', 'Bien'] },
  ]

  // Le jour local, en AAAA-MM-JJ. Jamais toISOString() : le soir, en France,
  // ce serait déjà demain.
  function jourIso(d) {
    const p = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  }

  function joursAvant(iso, n) {
    const [a, m, j] = iso.split('-').map(Number)
    const liste = []
    for (let k = 0; k < n; k++) liste.push(jourIso(new Date(a, m - 1, j - k)))
    return liste
  }

  // La phrase à emporter, ou null si rien ne se répète. Sur les 7 derniers
  // jours (aujourd'hui compris), dans l'ordre d'importance.
  function lecture(jours, aujourdhui) {
    const semaine = joursAvant(aujourdhui, 7).map((j) => jours[j]).filter(Boolean)
    const compte = (id, v) => semaine.filter((r) => r[id] === v).length
    if (compte('corps', 0) >= 3) return { domaine: 'corps', texte: 'Une douleur revient depuis plusieurs jours cette semaine. Et si tu en parlais à un médecin ?' }
    if (compte('sommeil', 0) >= 3) return { domaine: 'sommeil', texte: `${compte('sommeil', 0) >= 5 ? 'Plusieurs' : 'Trois'} nuits courtes sur les sept dernières. Ce soir, se coucher plus tôt ?` }
    if (compte('energie', 0) >= 4) return { domaine: 'energie', texte: 'L’énergie est basse depuis plusieurs jours. Qu’est-ce qui pourrait être allégé cette semaine ?' }
    return null
  }

  // Enregistre une réponse du jour ; oublie ce qui a plus de 60 jours.
  function noter(jours, aujourdhui, id, valeur) {
    const garder = new Set(joursAvant(aujourdhui, GARDER_JOURS))
    const suite = {}
    for (const [j, r] of Object.entries(jours)) if (garder.has(j)) suite[j] = r
    suite[aujourdhui] = Object.assign({}, suite[aujourdhui], { [id]: valeur })
    return suite
  }

  racine.SANTE = { CLE, QUESTIONS, jourIso, lecture, noter }

  if (typeof document === 'undefined') return

  racine.HUB_SALLES = (racine.HUB_SALLES || []).concat(function construireSante(H) {
    const { C, SANS, DESSINS, rect, paragraphe, plaque, maj, nouvelleSalle, allerA, rafraichirCliquables } = H
    const T = racine.HUB_THEME || {}
    const verre = T.verre || ((ctx, x, y, w, h, r) => rect(ctx, x, y, w, h, r, 'rgba(14,20,40,0.9)', null))
    H.ciels.sante = () => H.ciel((T.CIELS && T.CIELS.domaines) || [[0, '#0B1020'], [1, '#04060D']])

    let jours = {}
    let lisible = true
    try {
      const brut = localStorage.getItem(CLE)
      if (brut) jours = JSON.parse(brut).jours
      if (!jours || typeof jours !== 'object') throw new Error('format')
    } catch (e) {
      // Ne jamais écraser ce qu'on n'a pas réussi à lire.
      lisible = false
      jours = {}
      console.warn('[sante] réponses illisibles, elles ne seront pas modifiées', e)
    }
    function enregistrer() {
      if (!lisible) return
      try { localStorage.setItem(CLE, JSON.stringify({ jours })) } catch (e) { /* stockage indisponible : la séance continue */ }
    }

    DESSINS.santePanneau = (ctx, W, H2, d) => {
      verre(ctx, 4, 4, W - 8, H2 - 8, 30, { dense: true })
      const m = 50
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillStyle = C.or
      ctx.font = `600 ${H2 * 0.075}px ${SANS}`
      ;(T.capitales || ((c, t, x, y) => c.fillText(t.toUpperCase(), x, y)))(ctx, d.sur || 'Santé', m, H2 * 0.16)
      ctx.fillStyle = C.texte
      ctx.font = `600 ${H2 * 0.13}px ${SANS}`
      const y = paragraphe(ctx, d.titre || '', m, H2 * 0.38, W - 2 * m, H2 * 0.15, 2)
      if (d.texte) {
        ctx.fillStyle = C.clair
        ctx.font = `${H2 * 0.085}px ${SANS}`
        paragraphe(ctx, d.texte, m, y + H2 * 0.06, W - 2 * m, H2 * 0.11, 4)
      }
    }

    const s = nouvelleSalle('sante')
    const panneau = plaque(s, { w: 2.2, h: 0.85, dessin: 'santePanneau', position: '0 1.95 -2.5' })
    const reponses = [0, 1, 2].map((k) => plaque(s, {
      w: 0.68, h: 0.24, dessin: 'bouton', donnees: { texte: '' },
      position: `${(k - 1) * 0.74} 1.3 -2.4`, clic: () => repondre(k),
    }))
    const action = plaque(s, { w: 1.0, h: 0.2, dessin: 'bouton', donnees: { texte: 'Modifier' }, position: '0 0.85 -2.3', rotation: '-20 0 0', clic: () => { rang = 0; montrer() } })
    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.6 -1.9', rotation: '-25 0 0', clic: () => allerA('hub') })

    let rang = 0 // 0..2 : questions ; 3 : fin
    const aujourdhui = () => jourIso(new Date())

    function montrer() {
      const auj = jours[aujourdhui()] || {}
      if (rang < QUESTIONS.length) {
        const q = QUESTIONS[rang]
        maj(panneau, { sur: `Santé · ${rang + 1} sur ${QUESTIONS.length}`, titre: q.titre, texte: !lisible ? 'Tes réponses précédentes n’ont pas pu être lues : celles-ci ne seront pas enregistrées.' : rang === 0 ? 'Tes réponses restent dans ce navigateur, sur cet appareil. Rien n’est envoyé.' : '' })
        reponses.forEach((el, k) => {
          maj(el, { texte: q.reponses[k], plein: auj[q.id] === k })
          el.setAttribute('visible', true)
          el.dataset.clic = '1'
        })
        action.setAttribute('visible', false)
        action.dataset.clic = ''
      } else {
        const l = lecture(jours, aujourdhui())
        maj(panneau, {
          sur: 'Santé',
          titre: l ? 'Une chose à garder en tête' : 'Merci. C’est tout pour aujourd’hui.',
          texte: l ? l.texte : 'Rien qui se répète cette semaine. Reviens demain, ou quand tu veux.',
        })
        reponses.forEach((el) => { el.setAttribute('visible', false); el.dataset.clic = '' })
        action.setAttribute('visible', true)
        action.dataset.clic = '1'
      }
      rafraichirCliquables()
    }

    function repondre(k) {
      if (rang >= QUESTIONS.length) return
      jours = noter(jours, aujourdhui(), QUESTIONS[rang].id, k)
      enregistrer()
      rang++
      montrer()
    }

    s.addEventListener('entree-salle', () => {
      // Déjà répondu aujourd'hui : on montre directement la fin.
      const auj = jours[aujourdhui()] || {}
      rang = QUESTIONS.every((q) => auj[q.id] !== undefined) ? QUESTIONS.length : 0
      montrer()
    })
    montrer()
    return s
  })
})(typeof window !== 'undefined' ? window : globalThis)
