/* Salle « Langues » du Hub : des phrases anglaises de Tatoeba, en cartes à
 * répétition espacée.
 *
 * Une phrase vue pour la première fois se lit en anglais : on cherche ce
 * qu'elle veut dire, puis on retourne la carte. Quand elle est comprise deux
 * fois, le sens s'inverse : on la voit en français et on la dit en anglais, à
 * voix haute. On se note soi-même (« Je l'avais » / « Pas encore ») ; c'est
 * honnête et rapide, et c'est ce qui décide quand la phrase reviendra.
 *
 * Répétition espacée (boîtes de Leitner) : chaque réussite fait monter la
 * carte d'une boîte, et l'écart avant de la revoir grandit (1, 3, 7, 14, 30,
 * 60, 120 jours). Un oubli la ramène à demain, et une fois plus loin dans la
 * séance pour la retrouver tout de suite.
 *
 * Une séance : les phrases à revoir aujourd'hui (15 au plus), puis 5
 * nouvelles. Ensuite, c'est assez pour aujourd'hui, avec ce qu'on emporte.
 *
 * Phrases : Tatoeba (tatoeba.org), CC BY 2.0 FR, voir langues-phrases.js.
 * L'état reste dans ce navigateur (pas encore dans Supabase).
 *
 * La partie « planification » est pure et testée (tests/unit/langues.spec.ts) ;
 * construire(outils) dessine la salle avec les outils que lui passe hub.js.
 */
;(function (racine) {
  'use strict'

  const INTERVALLES = [1, 3, 7, 14, 30, 60, 120] // jours avant de revoir, selon la boîte atteinte
  const REVUES_MAX = 15
  const NOUVELLES = 5
  const SENS_INVERSE = 2 // à partir de cette boîte, on passe du français à l'anglais
  const ANCREE = 4 // une carte dans cette boîte ou au-delà est revue à plus de deux semaines

  // Un identifiant stable tiré de la phrase anglaise (djb2), pour que l'historique
  // survive si le fichier de phrases est régénéré dans un autre ordre.
  function id(anglais) {
    let h = 5381
    for (let i = 0; i < anglais.length; i++) h = ((h << 5) + h + anglais.charCodeAt(i)) | 0
    return (h >>> 0).toString(36)
  }

  // Le jour local de l'appareil, en nombre de jours. Jamais toISOString() :
  // le soir, en France, cela donnerait déjà le lendemain.
  function jour(date) {
    const d = date || new Date()
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)
  }

  // L'état d'une carte après une réponse. carte = { b: boîte, d: jour où la revoir, n: fois vue }.
  function apres(carte, juste, auj) {
    const c = carte || { b: 0, d: auj, n: 0 }
    const b = juste ? Math.min(c.b + 1, INTERVALLES.length) : 1
    return { b, d: auj + INTERVALLES[b - 1], n: (c.n || 0) + 1 }
  }

  // Comprendre (anglais → sens) tant que la carte est jeune, puis dire (français → anglais).
  const sens = (carte) => (carte && carte.b >= SENS_INVERSE ? 'dire' : 'comprendre')

  // Les cartes de la séance : d'abord les plus en retard, puis des nouvelles,
  // dans l'ordre du fichier (du plus simple au plus difficile).
  function composer(cartes, phrases, auj, nouvelles) {
    const dues = phrases
      .map((p) => ({ p, c: cartes[id(p[0])] }))
      .filter((x) => x.c && x.c.d <= auj)
      .sort((a, b) => a.c.d - b.c.d || a.c.b - b.c.b)
      .slice(0, REVUES_MAX)
      .map((x) => x.p)
    const neuves = []
    const combien = nouvelles == null ? NOUVELLES : nouvelles
    for (const p of phrases) {
      if (neuves.length >= combien) break
      if (!cartes[id(p[0])]) neuves.push(p)
    }
    return [...dues, ...neuves]
  }

  // Ce que dit la carte de droite : des phrases, pas un tableau de bord.
  function bilan(cartes, phrases, auj) {
    let vues = 0
    let ancrees = 0
    let dues = 0
    let prochaine = Infinity
    for (const p of phrases) {
      const c = cartes[id(p[0])]
      if (!c) continue
      vues++
      if (c.b >= ANCREE) ancrees++
      if (c.d <= auj) dues++
      else prochaine = Math.min(prochaine, c.d)
    }
    return { vues, ancrees, dues, restantes: phrases.length - vues, prochaine: prochaine === Infinity ? null : prochaine - auj }
  }

  // ---- La salle ------------------------------------------------------------------

  const CLE = 'horizon-ouvert.langues.v1'

  function construire(o) {
    const { C, SANS, SERIF, DESSINS, rect, paragraphe, plaque, maj, surCercle } = o
    // Verre dépoli du thème s'il est chargé, sinon un simple panneau sombre.
    const T = racine.HUB_THEME
    const panneauVerre = (ctx, W, H, r, accent) => (T && T.verre
      ? T.verre(ctx, 4, 4, W - 8, H - 8, r, { dense: true, accent })
      : rect(ctx, 4, 4, W - 8, H - 8, r, 'rgba(14,20,40,0.9)', accent))
    const JUSTE = C.juste || '#9cc5a1'
    const CLAIR = C.clair || '#d9dde4'
    const source = racine.PHRASES_TATOEBA
    const s = o.nouvelleSalle('langues')
    if (!source || !source.phrases.length) return s
    const phrases = source.phrases

    let memoire = { c: {} }
    let lisible = true
    try {
      const brut = localStorage.getItem(CLE)
      if (brut) memoire = JSON.parse(brut)
      if (!memoire || typeof memoire.c !== 'object' || memoire.c === null) throw new Error('format')
    } catch (e) {
      // Ne jamais écraser ce qu'on n'a pas réussi à lire.
      lisible = false
      memoire = { c: {} }
      console.warn('[hub] cartes de langues illisibles, elles ne seront pas modifiées', e)
    }
    function enregistrer() {
      if (!lisible) return
      try { localStorage.setItem(CLE, JSON.stringify(memoire)) } catch (e) { /* stockage indisponible : la séance continue */ }
    }

    // Voix anglaise du navigateur, s'il en a une (sur le casque comme sur ordinateur).
    const voix = racine.speechSynthesis
    function prononcer(texte) {
      if (!voix || !racine.SpeechSynthesisUtterance) return
      try {
        voix.cancel()
        const u = new racine.SpeechSynthesisUtterance(texte)
        u.lang = 'en-GB'
        const v = voix.getVoices().find((x) => /^en[-_]GB/i.test(x.lang)) || voix.getVoices().find((x) => /^en/i.test(x.lang))
        if (v) u.voice = v
        u.rate = 0.9
        voix.speak(u)
      } catch (e) { /* pas de voix : on lit, c'est tout */ }
    }

    // ---- Dessins ----

    DESSINS.carteLangue = (ctx, W, H, d) => {
      panneauVerre(ctx, W, H, 28, C.or)
      const m = 56
      ctx.textAlign = 'left'
      ctx.fillStyle = C.or
      ctx.font = `${H * 0.058}px ${SANS}`
      ctx.fillText(d.sur || '', m, H * 0.12)
      ctx.fillStyle = C.doux
      ctx.font = `${H * 0.055}px ${SANS}`
      paragraphe(ctx, d.consigne || '', m, H * 0.22, W - 2 * m, H * 0.07, 2)
      ctx.fillStyle = C.texte
      ctx.font = `600 ${H * (d.recto && d.recto.length > 40 ? 0.085 : 0.1)}px ${SERIF}`
      let y = paragraphe(ctx, d.recto || '', m, H * 0.4, W - 2 * m, H * 0.115, 3)
      if (d.verso) {
        ctx.fillStyle = C.or
        ctx.fillRect(m, y - H * 0.035, W * 0.12, 3)
        ctx.fillStyle = JUSTE
        ctx.font = `${H * 0.08}px ${SERIF}`
        y = paragraphe(ctx, d.verso, m, y + H * 0.07, W - 2 * m, H * 0.1, 3)
      }
      // Ce qu'on emporte : une phrase par ligne, l'anglais puis le français.
      if (d.liste && d.liste.length) {
        ctx.fillStyle = C.or
        ctx.font = `${H * 0.05}px ${SANS}`
        ctx.fillText('Ce que tu emportes', m, y)
        y += H * 0.085
      }
      for (const [en, fr] of d.liste || []) {
        ctx.fillStyle = C.texte
        ctx.font = `600 ${H * 0.06}px ${SERIF}`
        ctx.fillText(en, m, y)
        const x = m + ctx.measureText(en).width
        ctx.fillStyle = JUSTE
        ctx.font = `${H * 0.06}px ${SERIF}`
        ctx.fillText('  ·  ' + fr, x, y)
        y += H * 0.085
      }
      if (d.texte) {
        ctx.fillStyle = CLAIR
        ctx.font = `${H * 0.06}px ${SERIF}`
        paragraphe(ctx, d.texte, m, Math.max(y, H * 0.3) + H * 0.02, W - 2 * m, H * 0.078, 6)
      }
      ctx.fillStyle = C.eteint
      ctx.font = `${H * 0.042}px ${SANS}`
      ctx.textAlign = 'right'
      ctx.fillText(`Phrase : ${source.source} · ${source.licence}`, W - m, H * 0.94)
    }

    DESSINS.notreTexte = (ctx, W, H, d) => {
      panneauVerre(ctx, W, H, 26, null)
      const m = 36
      ctx.textAlign = 'left'
      ctx.fillStyle = C.or
      ctx.font = `600 ${H * 0.065}px ${SANS}`
      ctx.fillText(d.titre.toUpperCase(), m, H * 0.12)
      let y = H * 0.24
      for (const l of d.lignes || []) {
        ctx.fillStyle = l.ton === 'doux' ? C.doux : l.ton === 'sauge' ? JUSTE : C.texte
        ctx.font = `${l.gras ? '600 ' : ''}${H * (l.petit ? 0.052 : 0.062)}px ${l.serif ? SERIF : SANS}`
        y = paragraphe(ctx, l.t, m, y, W - 2 * m, H * (l.petit ? 0.068 : 0.08), 6) + H * 0.025
      }
    }

    // ---- Disposition : la carte devant, l'attribution à gauche, le bilan à droite ----

    const panneau = plaque(s, { w: 2.6, h: 1.25, dessin: 'carteLangue', position: '0 2.05 -2.6' })
    const action = plaque(s, { w: 1.3, h: 0.22, dessin: 'bouton', donnees: { texte: 'Commencer', plein: true }, position: '0 1.18 -2.5', clic: () => agir() })
    const notes = [
      { texte: 'Je l’avais', juste: true, x: -0.6 },
      { texte: 'Pas encore', juste: false, x: 0.6 },
    ].map((n) => plaque(s, { w: 1.1, h: 0.22, dessin: 'bouton', donnees: { texte: n.texte }, position: `${n.x} 1.18 -2.5`, clic: () => noter(n.juste) }))
    const ecouter = plaque(s, { w: 0.8, h: 0.18, dessin: 'bouton', donnees: { texte: '♪  Écouter' }, position: '0 0.86 -2.42', rotation: '-15 0 0', clic: () => carte && prononcer(carte[0]) })

    const gauche = surCercle(-58, 2.8, 0)
    const g = document.createElement('a-entity')
    g.setAttribute('position', gauche.position)
    g.setAttribute('rotation', gauche.rotation)
    s.appendChild(g)
    plaque(g, {
      w: 1.5, h: 1.2, dessin: 'notreTexte', position: '0 1.8 0',
      donnees: {
        titre: 'D’où viennent ces phrases',
        lignes: [
          { t: `Les phrases et leurs traductions viennent de ${source.source} (tatoeba.org), un recueil écrit par des bénévoles du monde entier.`, serif: true },
          { t: `Licence ${source.licence} : on peut les reprendre en citant ${source.source}.`, ton: 'doux', petit: true },
          { t: `${phrases.length} phrases courtes, relues et rangées du plus simple au plus difficile.`, ton: 'doux', petit: true },
        ],
      },
    })
    plaque(g, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.85 0', rotation: '-20 0 0', clic: () => o.allerA('hub') })

    const droite = surCercle(58, 2.8, 0)
    const dr = document.createElement('a-entity')
    dr.setAttribute('position', droite.position)
    dr.setAttribute('rotation', droite.rotation)
    s.appendChild(dr)
    const tableau = plaque(dr, { w: 1.5, h: 1.2, dessin: 'notreTexte', position: '0 1.8 0', donnees: { titre: 'Où j’en suis', lignes: [] } })

    function rafraichirBilan() {
      const b = bilan(memoire.c, phrases, jour())
      const quand = b.prochaine == null ? '' : b.prochaine === 1 ? 'demain' : `dans ${b.prochaine} jours`
      maj(tableau, {
        lignes: b.vues
          ? [
            // « dont 0 ancrée » se lisait « 1 ancrée » juste après un « Pas encore » : on le dit en mots.
            {
              t: `${b.vues} phrase${b.vues > 1 ? 's' : ''} rencontrée${b.vues > 1 ? 's' : ''}. `
                + (b.ancrees
                  ? `${b.ancrees === b.vues ? (b.vues > 1 ? 'Toutes sont' : 'Elle est') : `${b.ancrees} ${b.ancrees > 1 ? 'sont' : 'est'}`} bien ancrée${b.ancrees > 1 ? 's' : ''} (revue${b.ancrees > 1 ? 's' : ''} à plus de deux semaines).`
                  : 'Aucune n’est encore ancrée : une phrase l’est quand elle revient à plus de deux semaines.'),
              serif: true,
            },
            { t: b.dues ? `${b.dues} à revoir aujourd’hui.` : quand ? `Rien à revoir aujourd’hui. Prochaine révision ${quand}.` : 'Rien à revoir pour l’instant.', ton: b.dues ? 'sauge' : 'doux' },
            { t: `${b.restantes} nouvelles phrases t’attendent, cinq par séance.`, ton: 'doux', petit: true },
          ]
          : [
            { t: 'Rien encore : la première séance te fera rencontrer cinq phrases.', serif: true },
            { t: 'Chaque phrase revient juste avant que tu l’oublies : demain, dans trois jours, une semaine, puis de plus en plus loin.', ton: 'doux', petit: true },
          ],
      })
    }

    // ---- Déroulé d'une séance ----

    let mode = 'accueil' // accueil | recto | verso | fin
    let file = [] // à montrer, dans l'ordre : { p: [anglais, français], encore: remise après un oubli }
    let carte = null // la phrase en cours : [anglais, français]
    let encore = false
    let rang = 0
    let total = 0
    let deja = new Set() // ratées une fois dans cette séance (on ne les remet qu'une fois)
    let nouvellesVues = []
    let revues = 0

    function boutons(etat) {
      action.setAttribute('visible', etat === 'action')
      action.dataset.clic = etat === 'action' ? '1' : ''
      notes.forEach((n) => { n.setAttribute('visible', etat === 'notes'); n.dataset.clic = etat === 'notes' ? '1' : '' })
      const peutEcouter = !!voix && (mode === 'recto' || mode === 'verso') && (mode === 'verso' || sens(memoire.c[id(carte[0])]) === 'comprendre')
      ecouter.setAttribute('visible', peutEcouter)
      ecouter.dataset.clic = peutEcouter ? '1' : ''
      o.rafraichirCliquables()
    }

    function accueil() {
      mode = 'accueil'
      const b = bilan(memoire.c, phrases, jour())
      const premiere = b.vues === 0
      maj(panneau, {
        sur: 'Langues · anglais',
        consigne: '',
        liste: null,
        recto: premiere ? 'Des phrases d’anglais qui reviennent juste avant l’oubli.' : b.dues ? `${Math.min(b.dues, REVUES_MAX)} phrase${b.dues > 1 ? 's' : ''} à revoir, puis cinq nouvelles.` : 'Rien à revoir aujourd’hui : cinq nouvelles phrases.',
        verso: '',
        texte: (premiere
          ? 'Une phrase nouvelle se lit d’abord en anglais : cherche ce qu’elle veut dire, puis retourne la carte. Quand tu l’as comprise deux fois, elle revient en français et tu la dis en anglais, à voix haute. '
          : '')
          + 'Note-toi honnêtement : c’est ce qui décide quand la phrase reviendra. Environ cinq minutes.'
          + (lisible ? '' : ' (Tes cartes n’ont pas pu être lues : cette séance ne sera pas enregistrée.)'),
      })
      maj(action, { texte: 'Commencer', plein: true })
      boutons('action')
      rafraichirBilan()
    }

    function commencer(nouvelles) {
      file = composer(memoire.c, phrases, jour(), nouvelles).map((p) => ({ p, encore: false }))
      rang = 0
      total = file.length
      deja = new Set()
      nouvellesVues = []
      revues = 0
      if (!file.length) {
        mode = 'fin'
        maj(panneau, { sur: 'Langues · anglais', consigne: '', liste: null, recto: 'Tu as rencontré toutes les phrases.', verso: '', texte: 'Il ne reste que des révisions, qui reviendront à leur jour. D’autres langues ou d’autres phrases pourront s’ajouter.' })
        boutons(null)
        return
      }
      montrer()
    }

    function montrer() {
      mode = 'recto'
      carte = file[rang].p
      encore = file[rang].encore
      const c = memoire.c[id(carte[0])]
      const nouvelle = !c
      const s2 = sens(c)
      const ou = encore ? 'encore une fois' : `${rang + 1 - file.slice(0, rang).filter((x) => x.encore).length} sur ${total}`
      maj(panneau, {
        sur: `Langues · anglais · ${ou}${nouvelle ? ' · nouvelle' : ''}`,
        consigne: s2 === 'comprendre' ? 'Que veut dire cette phrase ?' : 'Dis-la en anglais, à voix haute.',
        recto: s2 === 'comprendre' ? carte[0] : carte[1],
        verso: '',
        liste: null,
        texte: '',
      })
      maj(action, { texte: 'Retourner la carte', plein: true })
      boutons('action')
      if (s2 === 'comprendre') prononcer(carte[0])
    }

    function retourner() {
      mode = 'verso'
      const s2 = sens(memoire.c[id(carte[0])])
      maj(panneau, { verso: s2 === 'comprendre' ? carte[1] : carte[0], consigne: 'Tu l’avais ?' })
      boutons('notes')
      if (s2 === 'dire') prononcer(carte[0])
    }

    function noter(juste) {
      if (mode !== 'verso') return
      const cle = id(carte[0])
      const avant = memoire.c[cle]
      // Une carte remise en fin de séance après un oubli : on la revoit sans la renoter.
      if (!encore) {
        if (!avant) nouvellesVues.push(carte)
        else revues++
        memoire.c[cle] = apres(avant, juste, jour())
        enregistrer()
        if (!juste && !deja.has(cle)) {
          deja.add(cle)
          file.splice(Math.min(rang + 4, file.length), 0, { p: carte, encore: true })
        }
      }
      rafraichirBilan()
      rang++
      if (rang < file.length) montrer()
      else fin()
    }

    function fin() {
      mode = 'fin'
      if (voix) voix.cancel()
      const b = bilan(memoire.c, phrases, jour())
      maj(panneau, {
        sur: 'Langues · anglais',
        recto: 'C’est assez pour aujourd’hui.',
        consigne: '',
        verso: '',
        liste: nouvellesVues.slice(0, 5),
        texte: (nouvellesVues.length ? '' : `Tu as revu ${revues} phrase${revues > 1 ? 's' : ''}. `)
          + (b.prochaine === 1 ? 'Elles reviendront demain, puis de plus en plus loin.' : ''),
      })
      maj(action, { texte: 'Cinq phrases de plus', plein: false })
      boutons('action')
    }

    function agir() {
      if (mode === 'accueil') commencer()
      else if (mode === 'fin') commencer(NOUVELLES)
      else if (mode === 'recto') retourner()
    }

    s.addEventListener('entree-salle', () => { if (mode === 'accueil' || mode === 'fin') accueil() })
    s.addEventListener('sortie-salle', () => { if (voix) voix.cancel() })
    accueil()
    return s
  }

  racine.LANGUES = { INTERVALLES, REVUES_MAX, NOUVELLES, id, jour, apres, sens, composer, bilan, construire }
  // Le Hub appelle chaque fonction de HUB_SALLES avec ses outils ; le portail est déclaré dans hub.js.
  racine.HUB_SALLES = (racine.HUB_SALLES || []).concat(function construireLangues(H) {
    // Bleu nuit, un horizon à peine lumineux, comme les autres salles.
    if (H.ciels && H.ciel) H.ciels.langues = () => H.ciel([[0, '#04060D'], [0.3, '#0B1020'], [0.44, '#121B34'], [0.49, '#1E3A5C'], [0.5, '#2C5A80'], [0.505, '#141C33'], [0.6, '#0B1020'], [1, '#04060D']])
    return construire(H)
  })
})(typeof window !== 'undefined' ? window : globalThis)
