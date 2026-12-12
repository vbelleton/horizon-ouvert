/* Le livre vivant : lire un article comme on lit un livre, dans le casque.
 *
 * - Deux pages ouvertes, qu'on tourne d'un geste : la page de droite fait avancer,
 *   celle de gauche fait revenir. La feuille tourne vraiment, d'un côté à l'autre.
 * - Le texte s'écrit à l'encre dorée quand une page apparaît, comme un livre
 *   qui répond ; une lettrine dorée ouvre l'article.
 * - Le livre respire doucement, quelques poussières dorées montent de la reliure.
 * - On l'attrape (gâchette latérale au casque, clic maintenu à l'ordinateur) pour
 *   l'approcher, le pencher, le lire de près : il reste là où on le lâche.
 *
 * Le Hub crée le livre (LIVRE.creer) et lui donne ses données par maj() :
 * { titre, source, publie, morceaux, page, complet }. Le livre découpe lui-même
 * le texte en pages qui tiennent, et écrit en retour donnees.pages (le nombre de
 * doubles pages) : « page » compte les doubles pages.
 */
/* global AFRAME */
;(function (racine) {
  'use strict'

  // Dimensions d'une page, en mètres, et finesse du dessin (pixels par mètre).
  const PAGE_L = 0.6
  const PAGE_H = 0.8
  const PPM = 1100
  const OUVERTURE = 10 // degrés : les deux pages forment un V ouvert vers soi
  const TOURNER_MS = 650
  const ENCRE_MS = 700 // le temps qu'une page met à s'écrire

  // Mise en page, en pixels sur la toile d'une page.
  const W = Math.round(PAGE_L * PPM)
  const H = Math.round(PAGE_H * PPM)
  const MARGE = 58
  const HAUT = 104
  const BAS = H - 74
  const CORPS = 27
  const INTERLIGNE = 41
  const TITRE = 37
  const INTER_TITRE = 47
  const LETTRINE_LIGNES = 3

  function creer(parent, H2, rappels) {
    const { C, SANS, SERIF, DESSINS } = H2
    const T = racine.HUB_THEME || {}
    const alpha = T.alpha || ((hex) => hex)
    const ENCRE = '#E9E1C9' // un blanc chaud, comme une encre sur papier sombre
    const OR = C.or

    // ---- Découpage en pages ------------------------------------------------------

    const mesure = document.createElement('canvas').getContext('2d')
    function lignesDe(texte, police, largeurDe) {
      mesure.font = police
      const mots = String(texte || '').split(/\s+/).filter(Boolean)
      const lignes = []
      let ligne = ''
      for (const mot of mots) {
        const essai = ligne ? ligne + ' ' + mot : mot
        if (mesure.measureText(essai).width > largeurDe(lignes.length) && ligne) {
          lignes.push(ligne)
          ligne = mot
        } else ligne = essai
      }
      if (ligne) lignes.push(ligne)
      return lignes
    }

    // Toutes les pages de l'article : la première porte le titre et la lettrine.
    function paginer(d) {
      const largeur = W - 2 * MARGE
      const titre = lignesDe(d.titre || '', `600 ${TITRE}px ${SERIF}`, () => largeur).slice(0, 4)
      let texte = (d.morceaux || []).join(' ').trim() || 'Pas de texte pour cet article : il se lit sur le site du journal.'
      const lettrine = texte.charAt(0)
      texte = texte.slice(1)
      mesure.font = `600 ${CORPS * 3.1}px ${SERIF}`
      const retrait = mesure.measureText(lettrine).width + 14
      const debutCorps = HAUT + titre.length * INTER_TITRE + 26
      const lignesPremiere = Math.floor((BAS - debutCorps) / INTERLIGNE)
      const lignesPage = Math.floor((BAS - HAUT) / INTERLIGNE)
      const toutes = lignesDe(texte, `${CORPS}px ${SERIF}`, (i) => (i < LETTRINE_LIGNES ? largeur - retrait : largeur))
      const pages = [{ titre, lettrine, retrait, debut: debutCorps, lignes: toutes.slice(0, lignesPremiere) }]
      for (let i = lignesPremiere; i < toutes.length; i += lignesPage) {
        pages.push({ debut: HAUT, lignes: toutes.slice(i, i + lignesPage) })
      }
      return pages
    }

    // ---- Dessin d'une page -------------------------------------------------------

    // d : { feuille, numero, cote: 'g' | 'd', entete, encre (0..1 : part écrite) }
    DESSINS.livrePage = (ctx, Wc, Hc, d) => {
      // Le papier : un bleu nuit profond, plus sombre vers la reliure.
      const versReliure = d.cote === 'g' ? Wc : 0
      const papier = ctx.createLinearGradient(versReliure, 0, Wc - versReliure, 0)
      papier.addColorStop(0, '#070B18')
      papier.addColorStop(0.08, '#0F1630')
      papier.addColorStop(1, '#141C38')
      ctx.fillStyle = papier
      ctx.fillRect(0, 0, Wc, Hc)
      // Un filet doré discret, à distance du bord.
      ctx.strokeStyle = alpha(OR, 0.28)
      ctx.lineWidth = 2
      ctx.strokeRect(22, 22, Wc - 44, Hc - 44)
      const f = d.feuille
      if (!f) return
      ctx.textBaseline = 'alphabetic'
      // En-tête courant et numéro de page.
      ctx.fillStyle = alpha(OR, 0.8)
      ctx.font = `600 18px ${SANS}`
      ctx.textAlign = d.cote === 'g' ? 'left' : 'right'
      ctx.fillText(d.entete || '', d.cote === 'g' ? MARGE : Wc - MARGE, 66)
      ctx.textAlign = 'center'
      ctx.font = `500 20px ${SERIF}`
      ctx.fillText(String(d.numero), Wc / 2, Hc - 38)

      // L'encre : les lignes déjà écrites, et la dernière qui apparaît.
      const total = (f.titre ? f.titre.length : 0) + f.lignes.length
      const ecrites = (d.encre == null ? 1 : d.encre) * total
      let k = 0
      const visible = () => Math.max(0, Math.min(1, ecrites - k))
      ctx.textAlign = 'left'
      if (f.titre) {
        ctx.font = `600 ${TITRE}px ${SERIF}`
        f.titre.forEach((l, i) => {
          ctx.globalAlpha = visible()
          ctx.fillStyle = '#F4EEDC'
          ctx.fillText(l, MARGE, HAUT + i * INTER_TITRE)
          k++
        })
        ctx.globalAlpha = 1
      }
      if (f.lettrine) {
        // La lettrine dorée, qui luit un peu.
        ctx.globalAlpha = Math.min(1, ecrites)
        ctx.save()
        ctx.shadowColor = alpha(OR, 0.9)
        ctx.shadowBlur = 18
        ctx.fillStyle = OR
        ctx.font = `600 ${CORPS * 3.1}px ${SERIF}`
        ctx.fillText(f.lettrine, MARGE - 2, f.debut + INTERLIGNE * 2 - 4)
        ctx.restore()
      }
      ctx.font = `${CORPS}px ${SERIF}`
      f.lignes.forEach((l, i) => {
        const a = visible()
        k++
        if (a <= 0) return
        ctx.globalAlpha = a
        // La ligne qui s'écrit garde une lueur d'or, puis sèche en encre claire.
        ctx.fillStyle = a < 1 ? OR : ENCRE
        const x = MARGE + (f.lettrine && i < LETTRINE_LIGNES ? f.retrait : 0)
        ctx.fillText(l, x, f.debut + i * INTERLIGNE)
      })
      ctx.globalAlpha = 1
    }

    // ---- Construction ---------------------------------------------------------------

    const racineEl = document.createElement('a-entity')
    racineEl.setAttribute('position', '0 1.32 -1.05')
    racineEl.setAttribute('rotation', '-32 0 0')
    racineEl.setAttribute('attrapable', 'id: livre; retenir: false')
    racineEl.donnees = {}
    parent.appendChild(racineEl)

    // Le livre respire : une montée et descente lente, d'un centimètre.
    const souffle = document.createElement('a-entity')
    souffle.setAttribute('animation__souffle', 'property: position; from: 0 0 0; to: 0 0.01 0; dur: 3200; dir: alternate; loop: true; easing: easeInOutSine')
    racineEl.appendChild(souffle)

    // La couverture, derrière les pages, et la reliure dorée.
    const couverture = document.createElement('a-entity')
    couverture.innerHTML = `
      <a-box position="${-PAGE_L / 2 - 0.004} 0 -0.012" rotation="0 ${OUVERTURE} 0" width="${PAGE_L + 0.03}" height="${PAGE_H + 0.03}" depth="0.012" material="color: #10183A; roughness: 0.8"></a-box>
      <a-box position="${PAGE_L / 2 + 0.004} 0 -0.012" rotation="0 ${-OUVERTURE} 0" width="${PAGE_L + 0.03}" height="${PAGE_H + 0.03}" depth="0.012" material="color: #10183A; roughness: 0.8"></a-box>
      <a-cylinder position="0 0 -0.01" radius="0.012" height="${PAGE_H + 0.03}" material="color: ${OR}; emissive: ${OR}; emissiveIntensity: 0.35"></a-cylinder>`
    souffle.appendChild(couverture)

    function page(cote, dessus) {
      // Un pivot sur la reliure, la page à côté : on tourne le pivot pour tourner la page.
      const pivot = document.createElement('a-entity')
      pivot.setAttribute('rotation', `0 ${cote === 'g' ? OUVERTURE : -OUVERTURE} 0`)
      const el = document.createElement('a-entity')
      el.setAttribute('position', `${cote === 'g' ? -PAGE_L / 2 : PAGE_L / 2} 0 ${dessus || 0}`)
      el.setAttribute('toile', { w: PAGE_L, h: PAGE_H, dessin: 'livrePage', ppm: PPM })
      el.donnees = { cote }
      el.dataset.clic = '1'
      el.dataset.poignee = '1'
      pivot.appendChild(el)
      souffle.appendChild(pivot)
      return { pivot, el }
    }
    const gauche = page('g')
    const droite = page('d')
    // Clic sur la page de droite : avancer ; sur celle de gauche : revenir.
    // Un même appui peut arriver deux fois (curseur + gâchette) : on n'en prend qu'un.
    let dernierClic = 0
    const unSeul = (f) => () => {
      const t = performance.now()
      if (t - dernierClic < 450) return
      dernierClic = t
      f()
    }
    gauche.el.addEventListener('click', unSeul(() => rappels.precedente()))
    droite.el.addEventListener('click', unSeul(() => rappels.suivante()))
    gauche.el.setAttribute('survol', '')
    droite.el.setAttribute('survol', '')

    // La feuille qui tourne : recto (page de droite qui s'en va), verso (nouvelle
    // page de gauche). Cachée tant qu'aucune page ne tourne.
    const feuille = document.createElement('a-entity')
    feuille.setAttribute('visible', false)
    const recto = document.createElement('a-entity')
    recto.setAttribute('position', `${PAGE_L / 2} 0 0.003`)
    recto.setAttribute('toile', { w: PAGE_L, h: PAGE_H, dessin: 'livrePage', ppm: PPM })
    recto.donnees = { cote: 'd' }
    const verso = document.createElement('a-entity')
    verso.setAttribute('position', `${PAGE_L / 2} 0 0.003`)
    verso.setAttribute('rotation', '0 180 0')
    verso.setAttribute('toile', { w: PAGE_L, h: PAGE_H, dessin: 'livrePage', ppm: PPM })
    verso.donnees = { cote: 'g' }
    feuille.appendChild(recto)
    feuille.appendChild(verso)
    souffle.appendChild(feuille)

    // Quelques poussières dorées qui montent de la reliure, lentement.
    for (let i = 0; i < 7; i++) {
      const p = document.createElement('a-circle')
      const x = (Math.random() - 0.5) * 0.5
      const dur = 4200 + Math.random() * 3500
      p.setAttribute('radius', 0.0035 + Math.random() * 0.003)
      p.setAttribute('material', `color: ${OR}; shader: flat; transparent: true; opacity: 0`)
      p.setAttribute('animation__monte', `property: position; from: ${x} ${-PAGE_H / 2 + 0.05} 0.03; to: ${x * 1.4} ${PAGE_H / 2 + 0.12} 0.16; dur: ${dur}; delay: ${Math.random() * 4000}; loop: true; easing: linear`)
      p.setAttribute('animation__luit', `property: material.opacity; from: 0.7; to: 0; dur: ${dur}; delay: ${Math.random() * 4000}; loop: true; easing: easeInQuad`)
      souffle.appendChild(p)
    }

    // ---- État ------------------------------------------------------------------------

    let feuilles = []
    let cle = null // le texte découpé, pour ne pas redécouper à chaque page
    let affichee = -1 // la double page montrée
    let encreFin = 0

    function entete(d, cote) {
      if (cote === 'g') return [d.source, d.complet ? 'article entier' : ''].filter(Boolean).join(' · ').toUpperCase()
      return d.titre ? String(d.titre).slice(0, 48) + (String(d.titre).length > 48 ? '…' : '') : ''
    }
    function donneesPage(d, i, cote) {
      return { cote, feuille: feuilles[i] || null, numero: i + 1, entete: feuilles[i] ? entete(d, cote) : '', encre: 1 }
    }
    function peindre(el, donnees) {
      el.donnees = donnees
      const t = el.components && el.components.toile
      if (t && t.canvas) t.redessiner()
    }

    // L'encre : la page s'écrit ligne après ligne. setTimeout plutôt que
    // requestAnimationFrame, qui ne tourne pas dans le casque (WebXR).
    // Chaque page a son propre jeton : une nouvelle écriture sur une page
    // arrête l'ancienne sur cette page seulement.
    function ecrire(els) {
      const debut = performance.now()
      const jeton = ++encreFin
      for (const el of els) el.jetonEncre = jeton
      const pas = () => {
        const k = Math.min(1, (performance.now() - debut) / ENCRE_MS)
        const encore = els.filter((el) => el.jetonEncre === jeton)
        for (const el of encore) { el.donnees.encre = k; peindre(el, el.donnees) }
        if (k < 1 && encore.length) setTimeout(pas, 45)
      }
      pas()
    }

    function montrerDouble(d, s, sens) {
      const g = donneesPage(d, 2 * s, 'g')
      const dr = donneesPage(d, 2 * s + 1, 'd')
      if (!sens || affichee < 0) {
        peindre(gauche.el, Object.assign(g, { encre: 0 }))
        peindre(droite.el, Object.assign(dr, { encre: 0 }))
        ecrire([gauche.el, droite.el])
        affichee = s
        return
      }
      const ancienne = affichee
      affichee = s
      const ancG = donneesPage(d, 2 * ancienne, 'g')
      const ancD = donneesPage(d, 2 * ancienne + 1, 'd')
      // En avant : la page de droite se soulève et passe à gauche.
      // En arrière : la page de gauche revient à droite.
      if (sens > 0) {
        peindre(recto, ancD)
        peindre(verso, Object.assign({}, g, { encre: 0 }))
        peindre(droite.el, Object.assign(dr, { encre: 0 }))
      } else {
        peindre(recto, Object.assign({}, dr, { encre: 0 }))
        peindre(verso, ancG)
        peindre(gauche.el, Object.assign(g, { encre: 0 }))
      }
      const de = sens > 0 ? -OUVERTURE : -(180 - OUVERTURE)
      const a = sens > 0 ? -(180 - OUVERTURE) : -OUVERTURE
      feuille.setAttribute('rotation', `0 ${de} 0`)
      feuille.setAttribute('visible', true)
      feuille.removeAttribute('animation__tourne')
      feuille.setAttribute('animation__tourne', { property: 'rotation', from: `0 ${de} 0`, to: `0 ${a} 0`, dur: TOURNER_MS, easing: 'easeInOutCubic' })
      ecrire(sens > 0 ? [droite.el] : [gauche.el])
      // La feuille arrivée, la page d'en dessous prend sa place.
      clearTimeout(feuille.fin)
      feuille.fin = setTimeout(() => {
        feuille.setAttribute('visible', false)
        if (sens > 0) { peindre(gauche.el, g); ecrire([gauche.el]) } else { peindre(droite.el, dr); ecrire([droite.el]) }
      }, TOURNER_MS)
    }

    // Le Hub appelle maj(livre, …) : on suit ses données.
    racineEl.surMaj = (d) => {
      const nouvelle = (d.morceaux || []).join(' ') + '|' + (d.titre || '')
      let sens = 0
      if (nouvelle !== cle) {
        const premiere = cle === null || !d.complet
        cle = nouvelle
        feuilles = paginer(d)
        d.pages = Math.max(1, Math.ceil(feuilles.length / 2))
        d.page = Math.min(d.page || 0, d.pages - 1)
        if (premiere) affichee = -1
      } else if (d.page !== affichee) {
        sens = d.page > affichee ? 1 : -1
        // Revenir au début d'un coup : pas de feuille qui tourne à l'envers sur tout le livre.
        if (Math.abs(d.page - affichee) > 1) sens = 0
      }
      montrerDouble(d, d.page || 0, sens)
    }

    return {
      el: racineEl,
      // Nouvel article : le livre revient devant soi, à sa place de lecture.
      ouvrir() {
        cle = null
        affichee = -1
        const c = racineEl.components && racineEl.components.attrapable
        if (c) c.remettre()
        racineEl.setAttribute('animation__ouvre', { property: 'scale', from: '0.85 0.85 0.85', to: '1 1 1', dur: 450, easing: 'easeOutCubic' })
      },
      montrer(oui) {
        racineEl.setAttribute('visible', oui)
        for (const el of [gauche.el, droite.el]) { el.dataset.clic = oui ? '1' : ''; el.dataset.poignee = oui ? '1' : '' }
      },
    }
  }

  racine.LIVRE = { creer, PAGE_L, PAGE_H }
})(typeof window !== 'undefined' ? window : globalThis)
