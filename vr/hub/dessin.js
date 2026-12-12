/* Salle de dessin : on trace dans l'air avec la gâchette de la manette.
 *
 * Chaque trait suit la manette tant que la gâchette est enfoncée. Les traits restent
 * dans la salle, dans ce navigateur, et partent avec le bouton « Effacer ». Rien n'est
 * envoyé ailleurs. Le composant n'agit que lorsque la salle de dessin est ouverte.
 * Chargé avant hub.js.
 */
/* global AFRAME, THREE */
(function () {
  'use strict'

  const MAX_POINTS = 2000
  const PAS_MIN = 0.004 // mètres : pas de point tant que la main n'a pas bougé
  const COULEURS = ['#4FD1FF', '#FFD166', '#EAF0FA']

  // Un trait = une ligne de points, sur une géométrie de taille fixe.
  // Tailles du pinceau. « fin » trace une ligne fine ; les autres posent une bille
  // à chaque point, de rayon r (en mètres).
  const TAILLES = [{ nom: 'fin', r: 0 }, { nom: 'moyen', r: 0.006 }, { nom: 'gros', r: 0.014 }]
  let tailleIdx = 0
  const BILLE = new THREE.SphereGeometry(1, 8, 6)

  function nouveauTrait(couleur, r) {
    if (r > 0) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(couleur), transparent: true, opacity: 0.95 })
      return { ligne: new THREE.Group(), n: 0, dernier: null, r, mat }
    }
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(MAX_POINTS * 3)
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setDrawRange(0, 0)
    const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(couleur), transparent: true, opacity: 0.95 })
    return { ligne: new THREE.Line(geo, mat), n: 0, dernier: null, r: 0 }
  }

  // Ajoute un point au trait : un sommet de ligne, ou une bille pour les gros pinceaux.
  function ajouterPoint(t, p) {
    if (t.r > 0) {
      const bille = new THREE.Mesh(BILLE, t.mat)
      bille.scale.setScalar(t.r)
      bille.position.copy(p)
      t.ligne.add(bille)
    } else {
      const pos = t.ligne.geometry.attributes.position
      pos.setXYZ(t.n, p.x, p.y, p.z)
      pos.needsUpdate = true
      t.ligne.geometry.setDrawRange(0, t.n + 1)
    }
    t.n++
    t.dernier = p
  }

  // Libère un trait (ligne, ou billes qui partagent un matériau).
  function liberer(o) {
    if (o.isLine) { o.geometry.dispose(); o.material.dispose(); return }
    const premiere = o.children[0]
    if (premiere) premiere.material.dispose()
  }

  // Sauvegarde : les traits et les calques restent dans ce navigateur (localStorage).
  // Si la clé ne se lit pas, on ne l'écrase jamais : on garde ce qu'on n'a pas su lire.
  const CLE = 'horizon-ouvert.dessin.v1'
  let lisible = true
  function lire() {
    try {
      const brut = localStorage.getItem(CLE)
      if (!brut) return null
      const d = JSON.parse(brut)
      if (!d || !Array.isArray(d.calques)) throw new Error('format')
      return d
    } catch (e) {
      lisible = false
      console.warn('[hub] dessin illisible, il ne sera pas modifié', e)
      return null
    }
  }
  function ecrire(d) {
    if (!lisible) return
    try { localStorage.setItem(CLE, JSON.stringify(d)) } catch (e) { /* stockage indisponible : on dessine quand même */ }
  }

  // Calques : un groupe par calque, dans la salle. Un trait va toujours sur le calque
  // actif ; un calque caché ne reçoit plus de traits et ne se voit plus.
  const NOMS_CALQUES = ['Décor', 'Personnages', 'Bulles']
  const calques = NOMS_CALQUES.map((nom, i) => ({ nom, index: i, groupe: null, visible: true }))
  let actif = 0

  function groupeDe(i) {
    const racine = document.getElementById('salle-dessin')
    if (!racine) return null
    const c = calques[i]
    if (!c.groupe) {
      c.groupe = new THREE.Group()
      c.groupe.name = 'calque-' + i
      racine.object3D.add(c.groupe)
    }
    c.groupe.visible = c.visible
    return c.groupe
  }

  function photo() {
    return {
      v: 1,
      actif,
      calques: calques.map((c) => {
        const traits = c.groupe ? c.groupe.children.map((l) => {
          const pts = []
          if (l.isLine) {
            const pos = l.geometry.attributes.position
            const n = l.geometry.drawRange.count
            for (let i = 0; i < n; i++) pts.push(+pos.getX(i).toFixed(4), +pos.getY(i).toFixed(4), +pos.getZ(i).toFixed(4))
            return { c: l.material.color.getHexString(), r: 0, pts }
          }
          l.children.forEach((b) => pts.push(+b.position.x.toFixed(4), +b.position.y.toFixed(4), +b.position.z.toFixed(4)))
          const premiere = l.children[0]
          return { c: premiere ? premiere.material.color.getHexString() : 'ffffff', r: premiere ? +premiere.scale.x.toFixed(4) : 0, pts }
        }) : []
        return { visible: c.visible, traits }
      }),
    }
  }

  function sauver() { ecrire(photo()) }

  // ---- Atelier de police ------------------------------------------------------------
  // Chaque lettre a son tracé, dessiné avec la manette. Les tracés sont enregistrés
  // dans ce navigateur (clé à part, on ne touche pas aux calques).
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  const POLICE_CLE = 'horizon-ouvert.police.v1'
  const COULEUR_POLICE = '#EAF0FA'
  let policeOn = false
  let lettreIdx = 0
  let policeLisible = true
  let glyphes = {}
  let apercuGroupe = null
  let hauteurFixe = null

  // La planche : une surface carrée où l'on dessine chaque lettre comme sur la toile. Deux
  // lignes la guident, la ligne de base et la hauteur des capitales. Les lettres sont mises à
  // l'échelle par la planche (une capitale = HAUTEUR_CAP), pas par la première lettre dessinée.
  // Unités de planche : x de -0,5 à 0,5, y = 0 sur la ligne de base. Le tout, en [x, y, 0, …].
  const PLANCHE_PX = 640
  const PLANCHE_M = 1.2
  const BASE_V = 0.30
  const CAP_V = 0.80
  const HAUTEUR_CAP = CAP_V - BASE_V
  let glyphes2 = {}
  let plancheEl = null
  let plancheCtx = null
  let plancheTex = null

  function lirePolice() {
    try {
      const brut = localStorage.getItem(POLICE_CLE)
      if (!brut) return
      const d = JSON.parse(brut)
      glyphes = (d && d.glyphes) || {}
      glyphes2 = (d && d.glyphes2) || {}
      hauteurFixe = (d && +d.hauteurFixe) || null
    } catch (e) {
      policeLisible = false
      console.warn('[hub] police illisible, elle ne sera pas modifiée', e)
    }
  }
  function sauverPolice() {
    if (!policeLisible) return
    try { localStorage.setItem(POLICE_CLE, JSON.stringify({ v: 2, glyphes, glyphes2, hauteurFixe })) } catch (e) { /* stockage indisponible */ }
  }
  // Montre ou cache la planche, et la redessine pour la lettre courante.
  function montrerLettre() {
    if (plancheEl) {
      plancheEl.setAttribute('visible', policeOn)
      // Cachée, elle ne doit pas arrêter le rayon : seule la classe le décide.
      plancheEl.classList.toggle('cliquable', policeOn)
    }
    if (policeOn) dessinerPlanche()
  }

  // Redessine la planche : fond, lignes-guides, lettre en filigrane, traits de la lettre.
  function dessinerPlanche() {
    if (!plancheCtx) return
    const g = plancheCtx
    const W = PLANCHE_PX
    const lettre = ALPHABET[lettreIdx]
    g.fillStyle = '#131B33'
    g.fillRect(0, 0, W, W)
    const yBase = (1 - BASE_V) * W
    const yCap = (1 - CAP_V) * W
    const yX = (1 - (BASE_V + 0.7 * HAUTEUR_CAP)) * W
    g.save()
    g.font = '700 460px Inter, system-ui, sans-serif'
    g.textAlign = 'center'
    g.fillStyle = 'rgba(234,240,250,0.07)'
    g.fillText(lettre, W / 2, yBase)
    g.restore()
    const ligne = (y, couleur, texte) => {
      g.save()
      g.setLineDash([12, 9])
      g.lineWidth = 2
      g.strokeStyle = couleur
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke()
      g.setLineDash([])
      g.fillStyle = couleur
      g.font = '500 20px Inter, system-ui, sans-serif'
      g.fillText(texte, 12, y - 8)
      g.restore()
    }
    ligne(yCap, 'rgba(255,209,102,0.85)', 'capitales')
    ligne(yX, 'rgba(234,240,250,0.35)', 'minuscules')
    ligne(yBase, 'rgba(79,209,255,0.9)', 'ligne de base')
    g.fillStyle = 'rgba(234,240,250,0.9)'
    g.font = '600 26px Inter, system-ui, sans-serif'
    g.fillText('Lettre ' + lettre, 12, 34)
    const pieces = glyphes2[lettre] || []
    g.strokeStyle = COULEUR_POLICE
    g.lineWidth = 14
    g.lineCap = 'round'
    g.lineJoin = 'round'
    pieces.forEach((pts) => {
      g.beginPath()
      for (let k = 0; k < pts.length; k += 3) {
        const px = (pts[k] + 0.5) * W
        const py = (1 - (pts[k + 1] + BASE_V)) * W
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py)
      }
      g.stroke()
    })
    if (!pieces.length && glyphes[lettre] && glyphes[lettre].length) {
      g.fillStyle = 'rgba(255,209,102,0.9)'
      g.font = '500 22px Inter, system-ui, sans-serif'
      g.fillText('Cette lettre vient d’un ancien dessin : redessine-la ici.', 12, W - 16)
    }
    if (plancheTex) plancheTex.needsUpdate = true
  }

  // Un point de la visée, ajouté au morceau en cours de la planche.
  function pointPlanche(etat, v) {
    const x = v.u - 0.5
    const y = v.v - BASE_V
    if (etat.dernier && Math.hypot(x - etat.dernier.x, y - etat.dernier.y) < 0.004) return
    if (etat.piece.length / 3 >= MAX_POINTS) return
    if (plancheCtx) {
      const g = plancheCtx
      const W = PLANCHE_PX
      g.strokeStyle = COULEUR_POLICE
      g.fillStyle = COULEUR_POLICE
      g.lineWidth = 14
      g.lineCap = 'round'
      g.beginPath()
      const px = (x + 0.5) * W
      const py = (1 - (y + BASE_V)) * W
      if (etat.dernier) { g.moveTo((etat.dernier.x + 0.5) * W, (1 - (etat.dernier.y + BASE_V)) * W); g.lineTo(px, py); g.stroke() }
      else { g.arc(px, py, 7, 0, Math.PI * 2); g.fill() }
      if (plancheTex) plancheTex.needsUpdate = true
    }
    etat.piece.push(+x.toFixed(4), +y.toFixed(4), 0)
    etat.dernier = { x, y }
  }
  // Ferme le morceau en cours : un point seul devient un petit trait (un point de lettre).
  function fermerPiece(etat) {
    if (etat.piece.length === 3) etat.piece.push(etat.piece[0], etat.piece[1], 0)
    if (etat.piece.length >= 6) etat.pieces.push(etat.piece)
    etat.piece = []
    etat.dernier = null
  }

  // Construit la planche dans la salle (cachée tant qu'on n'est pas en mode Police).
  function planche(salle) {
    const c = document.createElement('canvas')
    c.width = PLANCHE_PX; c.height = PLANCHE_PX
    plancheCtx = c.getContext('2d')
    plancheEl = document.createElement('a-plane')
    plancheEl.setAttribute('width', String(PLANCHE_M))
    plancheEl.setAttribute('height', String(PLANCHE_M))
    plancheEl.setAttribute('position', '0 1.65 -2.45')
    plancheEl.setAttribute('material', { shader: 'flat', color: '#FFFFFF', side: 'double' })
    plancheEl.setAttribute('visible', false)
    salle.appendChild(plancheEl)
    plancheEl.addEventListener('loaded', () => {
      const mat = plancheEl.getObject3D('mesh') && plancheEl.getObject3D('mesh').material
      if (!mat) return
      plancheTex = new AFRAME.THREE.CanvasTexture(c)
      plancheTex.colorSpace = AFRAME.THREE.SRGBColorSpace
      mat.map = plancheTex
      mat.needsUpdate = true
      dessinerPlanche()
    })
    return plancheEl
  }

  // Aperçu : chaque lettre est ramenée à la même hauteur (0,36 m), à l'origine, puis posée
  // à la suite avec un petit espace. Les espaces entre mots sont plus larges.
  const HAUTEUR_LETTRE = 0.36
  const ESPACE_LETTRE = 0.1
  const ESPACE_MOT = 0.28
  let motCourant = 'HORIZON'
  let apercuVisible = false
  let champMot = null

  // Hauteur d'une lettre tracée (0 si rien de lisible).
  function hauteurDe(traits) {
    let minY = Infinity, maxY = -Infinity
    traits.forEach((pts) => { for (let k = 1; k < pts.length; k += 3) { minY = Math.min(minY, pts[k]); maxY = Math.max(maxY, pts[k]) } })
    return maxY - minY > 0.001 ? maxY - minY : 0
  }

  // Échelle de la police : la hauteur de la première lettre dessinée devient
  // HAUTEUR_LETTRE, et reste fixée. Ainsi l'aperçu ne bouge pas quand on ajoute des lettres.
  function hauteurReference() {
    if (hauteurFixe) return HAUTEUR_LETTRE / hauteurFixe
    const hauteurs = Object.values(glyphes).map(hauteurDe).filter((h) => h > 0).sort((a, b) => a - b)
    if (!hauteurs.length) return 1
    hauteurs.sort((a, b) => a - b)
    const mediane = hauteurs[Math.floor(hauteurs.length / 2)]
    return HAUTEUR_LETTRE / mediane
  }

  function construireApercu() {
    const racine = document.getElementById('salle-dessin')
    if (!racine) return
    if (!apercuGroupe) {
      apercuGroupe = new THREE.Group()
      apercuGroupe.name = 'apercu'
      racine.object3D.add(apercuGroupe)
    }
    apercuGroupe.children.slice().forEach((l) => { apercuGroupe.remove(l); liberer(l) })
    apercuGroupe.visible = apercuVisible
    if (!apercuVisible) return
    const Z = -2.6
    const BASE = 2.2
    // Une seule échelle pour toute la police : la hauteur médiane des lettres dessinées
    // devient HAUTEUR_LETTRE. Une lettre tracée plus petite reste plus petite (un I
    // n'est pas un O), et toutes les lettres reposent sur la même ligne de base.
    const echelle = hauteurReference()
    const lettres = motCourant.split('').map((ch) => {
      if (ch === ' ') return { ch, espace: true, avance: ESPACE_MOT }
      const neuf = glyphes2[ch] || []
      if (neuf.length) {
        // Lettre dessinée sur la planche : la ligne de base est y = 0, la hauteur d'une capitale HAUTEUR_CAP.
        let minX = Infinity, maxX = -Infinity
        neuf.forEach((pts) => { for (let k = 0; k < pts.length; k += 3) { minX = Math.min(minX, pts[k]); maxX = Math.max(maxX, pts[k]) } })
        const ech = HAUTEUR_LETTRE / HAUTEUR_CAP
        return { ch, traits: neuf, minX, minY: 0, echelle: ech, avance: Math.max(maxX - minX, 0.05) * ech + ESPACE_LETTRE }
      }
      const traits = glyphes[ch] || []
      if (!traits.length) return { ch, vide: true, avance: ESPACE_MOT }
      let minX = Infinity, minY = Infinity, maxX = -Infinity
      traits.forEach((pts) => { for (let k = 0; k < pts.length; k += 3) { minX = Math.min(minX, pts[k]); maxX = Math.max(maxX, pts[k]); minY = Math.min(minY, pts[k + 1]) } })
      return { ch, traits, minX, minY, echelle, avance: (maxX - minX) * echelle + ESPACE_LETTRE }
    })
    const largeur = lettres.reduce((t, l) => t + l.avance, 0)
    let curseur = -largeur / 2
    lettres.forEach((l) => {
      if (!l.traits) { curseur += l.avance; return }
      l.traits.forEach((pts) => {
        const n = Math.min(Math.floor(pts.length / 3), MAX_POINTS)
        if (!n) return
        const tr = nouveauTrait(COULEUR_POLICE, 0)
        for (let k = 0; k < n; k++) {
          ajouterPoint(tr, new THREE.Vector3(curseur + (pts[k * 3] - l.minX) * l.echelle, BASE + (pts[k * 3 + 1] - l.minY) * l.echelle, Z))
        }
        apercuGroupe.add(tr.ligne)
      })
      curseur += l.avance
    })
  }

  // Champ de saisie du mot : sur ordinateur seulement.
  function ouvrirChamp() {
    if (!champMot) {
      champMot = document.createElement('input')
      champMot.type = 'text'
      champMot.placeholder = 'Mot à écrire'
      champMot.maxLength = 24
      champMot.value = motCourant === 'HORIZON' ? '' : motCourant
      Object.assign(champMot.style, {
        position: 'fixed', left: '12px', top: '12px', zIndex: '10', width: '240px',
        font: '18px Inter, system-ui, sans-serif', padding: '8px 12px', borderRadius: '10px',
        background: 'rgba(18,26,50,0.92)', color: '#EAF0FA', border: '1px solid rgba(79,209,255,0.6)',
      })
      champMot.addEventListener('input', () => {
        window.DESSIN.fixerMot(champMot.value)
        if (!apercuVisible) window.DESSIN.apercu()
      })
      document.body.appendChild(champMot)
    }
    champMot.style.display = 'block'
    champMot.focus()
  }

  // Remet les traits sauvegardés dans la salle (au chargement de la salle de dessin).
  function restaurer() {
    lirePolice()
    const d = lire()
    if (!d) return
    actif = Math.min(Math.max(+d.actif || 0, 0), calques.length - 1)
    d.calques.forEach((cd, i) => {
      if (!calques[i] || !cd) return
      calques[i].visible = cd.visible !== false
      const g = groupeDe(i)
      if (!g) return
      ;(cd.traits || []).forEach((t) => {
        const n = Math.min(Math.floor(t.pts.length / 3), MAX_POINTS)
        if (!n) return
        if (t.r > 0) {
          const tr = nouveauTrait('#' + t.c, t.r)
          for (let k = 0; k < n; k++) ajouterPoint(tr, new THREE.Vector3(t.pts[k * 3], t.pts[k * 3 + 1], t.pts[k * 3 + 2]))
          g.add(tr.ligne)
          return
        }
        const tr = nouveauTrait('#' + t.c, 0)
        const pos = tr.ligne.geometry.attributes.position
        for (let k = 0; k < n; k++) pos.setXYZ(k, t.pts[k * 3], t.pts[k * 3 + 1], t.pts[k * 3 + 2])
        pos.needsUpdate = true
        tr.ligne.geometry.setDrawRange(0, n)
        tr.n = n
        g.add(tr.ligne)
      })
    })
  }

  // Un panneau importé se prend à la gâchette quand le rayon le vise, et se pose
  // quand on relâche. Pendant qu'on le tient, la manette ne trace pas.
  AFRAME.registerComponent('deplacable', {
    init() {
      this.main = null
      this.tenu = null
      this.survolant = false
      this.prendre = () => {
        if (!this.main || this.tenu) return
        this.tenu = this.main
        this.tenu.object3D.attach(this.el.object3D)
      }
      this.lacher = () => {
        if (!this.tenu) return
        const parent = this.el.parentEl
        if (parent) parent.object3D.attach(this.el.object3D)
        this.tenu = null
        if (!this.survolant) this.nettoyer()
      }
      this.survol = (ev) => {
        this.survolant = true
        if (this.main) return
        const main = ev.detail.el
        this.main = main
        if (!main.__panneaux) main.__panneaux = new Set()
        main.__panneaux.add(this.el)
        main.addEventListener('triggerdown', this.prendre)
        main.addEventListener('triggerup', this.lacher)
      }
      this.fin = () => {
        this.survolant = false
        if (!this.tenu) this.nettoyer()
      }
      this.el.addEventListener('raycaster-intersected', this.survol)
      this.el.addEventListener('raycaster-intersected-cleared', this.fin)
    },
    nettoyer() {
      if (!this.main) return
      this.main.removeEventListener('triggerdown', this.prendre)
      this.main.removeEventListener('triggerup', this.lacher)
      if (this.main.__panneaux) this.main.__panneaux.delete(this.el)
      this.main = null
    },
    remove() {
      this.el.removeEventListener('raycaster-intersected', this.survol)
      this.el.removeEventListener('raycaster-intersected-cleared', this.fin)
      this.nettoyer()
    },
  })


  // ---- Toile 2D -----------------------------------------------------------------
  // Une vraie surface : on dessine dessus, la pointe de l'outil est visible, et la
  // couleur se choisit dans une palette complète (toutes les nuances).
  const TOILE_W = 1600
  const TOILE_H = 1000
  const TOILE_CLE = 'horizon-ouvert.toile.v1'
  const FONDS = { sombre: '#131B33', papier: '#F3EFE6' }
  const FOND_CLE = 'horizon-ouvert.toile.fond.v1'
  let fondToile = 'sombre'
  let modeAirOn = false
  const PINCEAUX_PX = [3, 10, 24]
  let toileEl = null
  let toileCanvas = null
  let toileCtx = null
  let toileTex = null
  let toileLisible = true
  let couleurToile = '#EAF0FA'
  let curseur = null

  // Plusieurs planches pour raconter une histoire. La première garde l'ancienne clé,
  // pour retrouver la toile d'avant ; les suivantes ont la leur.
  const PLANCHES_MAX = 6
  const PAGE_CLE = 'horizon-ouvert.toile.page.v1'
  let page = 0
  const clePage = (n) => (n === 0 ? TOILE_CLE : TOILE_CLE + '.p' + (n + 1))

  // Peint le fond, puis la planche n enregistrée s'il y en a une.
  function chargerPage(n) {
    page = n
    toileLisible = true
    toileCtx.fillStyle = FONDS[fondToile]
    toileCtx.fillRect(0, 0, TOILE_W, TOILE_H)
    if (toileTex) toileTex.needsUpdate = true
    try {
      const brut = localStorage.getItem(clePage(n))
      if (brut) {
        // Tant que l'image n'est pas posée, on n'enregistre rien par-dessus.
        toileLisible = false
        const img = new Image()
        img.onload = () => {
          if (page !== n) return
          toileCtx.drawImage(img, 0, 0, TOILE_W, TOILE_H)
          toileLisible = true
          if (toileTex) toileTex.needsUpdate = true
        }
        img.onerror = () => console.warn('[hub] planche illisible, elle ne sera pas modifiée', n + 1)
        img.src = brut
      }
    } catch (e) {
      toileLisible = false
      console.warn('[hub] toile illisible, elle ne sera pas modifiée', e)
    }
  }

  function creerToileCanvas() {
    toileCanvas = document.createElement('canvas')
    toileCanvas.width = TOILE_W
    toileCanvas.height = TOILE_H
    toileCtx = toileCanvas.getContext('2d')
    let n = 0
    try {
      if (localStorage.getItem(FOND_CLE) === 'papier') fondToile = 'papier'
      n = Math.min(Math.max(parseInt(localStorage.getItem(PAGE_CLE), 10) || 0, 0), PLANCHES_MAX - 1)
    } catch (e) { /* stockage indisponible */ }
    chargerPage(n)
    chargerPolicesBD()
  }

  // Enregistre la planche courante. Renvoie false si elle n'a pas pu l'être (stockage plein).
  function sauverToile() {
    if (!toileLisible) return false
    try { localStorage.setItem(clePage(page), toileCanvas.toDataURL('image/jpeg', 0.85)); return true } catch (e) { return false }
  }

  // Passe à une autre planche (sens = +1 ou -1). L'historique d'annulation de la toile
  // appartient à la planche quittée : on l'oublie.
  function changerPage(sens) {
    if (!toileCtx) return page
    const n = page + sens
    if (n < 0 || n >= PLANCHES_MAX) return page
    sauverToile()
    for (let i = annulations.length - 1; i >= 0; i--) if (annulations[i].t === 'toile') annulations.splice(i, 1)
    refaites.length = 0
    gabaritEntree = null
    bullesPosees = []
    chargerPage(n)
    try { localStorage.setItem(PAGE_CLE, String(n)) } catch (e) { /* stockage indisponible */ }
    return page
  }

  // Le point visé sur la toile, en pixels de la toile (ou null).
  function visee(el, cible) {
    const r = el.components && el.components.raycaster
    const but = cible || toileEl
    if (!r || !r.intersections || !r.intersections.length || !but) return null
    // Le plus proche d'abord : un bouton devant la toile la masque, on ne dessine pas à travers.
    const i = r.intersections[0]
    if (!i.object || i.object.el !== but || !i.uv) return null
    return { x: i.uv.x * TOILE_W, y: (1 - i.uv.y) * TOILE_H, u: i.uv.x, v: i.uv.y, point: i.point }
  }

  function traitToile(a, b, px, couleur) {
    toileCtx.strokeStyle = couleur
    toileCtx.fillStyle = couleur
    toileCtx.lineWidth = px
    toileCtx.lineCap = 'round'
    toileCtx.lineJoin = 'round'
    toileCtx.beginPath()
    if (!a) { toileCtx.arc(b.x, b.y, px / 2, 0, Math.PI * 2); toileCtx.fill() }
    else { toileCtx.moveTo(a.x, a.y); toileCtx.lineTo(b.x, b.y); toileCtx.stroke() }
    if (toileTex) toileTex.needsUpdate = true
  }

  // Un nuage d'aérographe : des disques doux, posés tout le long du segment.
  function nuage(a, b, px, couleur) {
    const r = px * 1.6 + 10
    const d = a ? Math.hypot(b.x - a.x, b.y - a.y) : 0
    const n = Math.max(1, Math.ceil(d / (r * 0.35)))
    toileCtx.save()
    // Le canevas rend toute couleur opaque en #rrggbb : on peut y ajouter une transparence.
    toileCtx.fillStyle = couleur
    const hex = toileCtx.fillStyle
    for (let i = a ? 1 : 0; i <= n; i++) {
      const t = a ? i / n : 0
      const x = a ? a.x + (b.x - a.x) * t : b.x
      const y = a ? a.y + (b.y - a.y) * t : b.y
      const g = toileCtx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, hex + '22'); g.addColorStop(1, hex + '00')
      toileCtx.fillStyle = g
      toileCtx.beginPath(); toileCtx.arc(x, y, r, 0, Math.PI * 2); toileCtx.fill()
    }
    toileCtx.restore()
    if (toileTex) toileTex.needsUpdate = true
  }

  // Le trait pendant qu'on dessine, avec son reflet si la symétrie est active.
  function toucher(e, a, b) {
    const f = e.sorte === 'aero' && !e.gomme ? nuage : traitToile
    f(a, b, e.px, e.encre)
    if (e.symetrie) f(a && miroir(a), miroir(b), e.px, e.encre)
  }

  // Une copie de la toile, pour annuler un coup de pinceau.
  function copieToile() {
    const c = document.createElement('canvas')
    c.width = TOILE_W; c.height = TOILE_H
    c.getContext('2d').drawImage(toileCanvas, 0, 0)
    return c
  }

  // La pointe : une bague de la couleur et de la taille de l'outil, visible dès qu'on
  // vise la toile (avant même d'appuyer). Chaque main dit ce qu'elle vise.
  const pointes = new Map()
  function pointe(main, point, px) {
    if (!curseur) return
    pointes.set(main, point ? { point, px } : null)
    let actif = null
    pointes.forEach((v) => { if (v) actif = v })
    if (!actif) { curseur.visible = false; return }
    if (!supportEl) return
    const local = actif.point.clone()
    supportEl.object3D.worldToLocal(local)
    curseur.position.set(local.x, local.y, local.z + 0.02)
    // Au moins 1,4 cm de rayon, sinon la pointe disparaît à cette distance.
    curseur.scale.setScalar(Math.max((actif.px / 2) * (2.4 / TOILE_W), 0.014))
    curseur.material.color.set(gommeOn ? '#FFD166' : couleurToile)
    curseur.visible = true
  }

  // La gomme peint la couleur du fond, plus large que le pinceau.
  // Outil de la toile : pinceau, gomme ou remplir (pot de peinture).
  // Ligne, rectangle, ellipse : d'un coin à l'autre, en tenant la gâchette.
  // Pipette : prend la couleur visée sur la toile.
  const OUTILS_TOILE = ['pinceau', 'gomme', 'remplir', 'ligne', 'rectangle', 'ellipse', 'pipette']
  const OUTILS_FORMES = ['ligne', 'rectangle', 'ellipse']
  let outil = 'pinceau'
  // Correction automatique : un trait qui ressemble à une droite, un cercle, un
  // rectangle ou un triangle devient cette forme, nette (formes.js).
  const CORRECTION_CLE = 'horizon-ouvert.toile.correction.v1'
  let correctionOn = true
  try { correctionOn = localStorage.getItem(CORRECTION_CLE) !== 'non' } catch (e) { /* stockage indisponible */ }
  // Quatre pinceaux, comme dans les logiciels de dessin : plume (épaisse au milieu,
  // effilée aux bouts), crayon (fin, avec du grain), feutre (régulier, un peu
  // transparent), aérographe (un nuage doux).
  const PINCEAUX_SORTES = ['plume', 'crayon', 'feutre', 'aero']
  let pinceauSorte = 'plume'
  // Symétrie : ce qu'on trace à gauche se trace aussi à droite, en miroir.
  let symetrieOn = false
  // Lissage : la pointe suit la main avec un peu de retard, ce qui gomme les tremblements.
  let lissageOn = false
  const LISSAGE = 0.3
  const miroir = (p) => ({ x: TOILE_W - p.x, y: p.y })
  let axeSymetrie = null
  let gommeOn = false
  const encreTrait = () => (gommeOn ? FONDS[fondToile] : couleurToile)
  const tailleTrait = () => (gommeOn ? PINCEAUX_PX[tailleIdx] * 2.5 + 12 : PINCEAUX_PX[tailleIdx])

  // La palette : toute la teinte, avec clair et foncé. Un clic prend la couleur visée.
  let palettePixels = null
  function palette(salle) {
    const c = document.createElement('canvas')
    c.width = 512; c.height = 288
    const g = c.getContext('2d')
    // 256 px de teintes (clair en haut, foncé en bas), puis 32 px de gris du blanc au noir.
    const teintes = g.createLinearGradient(0, 0, c.width, 0)
    for (let i = 0; i <= 6; i++) teintes.addColorStop(i / 6, `hsl(${i * 60}, 100%, 50%)`)
    g.fillStyle = teintes; g.fillRect(0, 0, c.width, 256)
    const clair = g.createLinearGradient(0, 0, 0, 256)
    clair.addColorStop(0, 'rgba(255,255,255,1)'); clair.addColorStop(0.5, 'rgba(255,255,255,0)')
    clair.addColorStop(0.5, 'rgba(0,0,0,0)'); clair.addColorStop(1, 'rgba(0,0,0,1)')
    g.fillStyle = clair; g.fillRect(0, 0, c.width, 256)
    const gris = g.createLinearGradient(0, 0, c.width, 0)
    gris.addColorStop(0, '#ffffff'); gris.addColorStop(1, '#000000')
    g.fillStyle = gris; g.fillRect(0, 256, c.width, 32)
    palettePixels = g
    const el = document.createElement('a-plane')
    el.setAttribute('class', 'cliquable')
    el.setAttribute('width', '0.9')
    el.setAttribute('height', '0.506')
    el.setAttribute('position', '2.15 2.25 -2.4')
    el.setAttribute('rotation', '0 -30 0')
    el.setAttribute('material', { shader: 'flat', color: '#FFFFFF', side: 'double' })
    salle.appendChild(el)
    el.addEventListener('loaded', () => {
      const mat = el.getObject3D('mesh') && el.getObject3D('mesh').material
      if (!mat) return
      const tex = new AFRAME.THREE.CanvasTexture(c)
      tex.colorSpace = AFRAME.THREE.SRGBColorSpace
      mat.map = tex; mat.needsUpdate = true
    })
    el.palette = true
    // Un aperçu de la couleur choisie, sous la palette.
    pastille = document.createElement('a-plane')
    pastille.setAttribute('width', '0.9')
    pastille.setAttribute('height', '0.1')
    pastille.setAttribute('position', '1.9 1.9 -2.4')
    pastille.setAttribute('rotation', '0 -30 0')
    pastille.setAttribute('material', { shader: 'flat', color: couleurToile, side: 'double' })
    salle.appendChild(pastille)
    return el
  }
  let pastille = null
  function choisirCouleur(c) {
    couleurToile = c
    // Prendre une couleur, c'est reprendre le pinceau (le pot de peinture garde la sienne).
    if (outil === 'gomme') { outil = 'pinceau'; gommeOn = false }
    if (window.DESSIN && window.DESSIN.surEtat) window.DESSIN.surEtat()
    if (pastille) pastille.setAttribute('material', 'color', c)
  }

  // Couleur visée sur la palette, en hexadécimal.
  function couleurPalette(uv) {
    if (!palettePixels) return null
    const x = Math.min(511, Math.max(0, Math.floor(uv.x * 512)))
    const y = Math.min(287, Math.max(0, Math.floor((1 - uv.y) * 288)))
    const [r, g, b] = palettePixels.getImageData(x, y, 1, 1).data
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
  }

  // Construit la toile dans la salle de dessin.
  let supportEl = null
  function toile(salle) {
    creerToileCanvas()
    // La toile et son cadre sur un même support, qu'on attrape (gâchette latérale
    // au casque, clic maintenu à l'ordinateur) pour la rapprocher ou la pencher.
    supportEl = document.createElement('a-entity')
    supportEl.setAttribute('position', '0 1.65 -2.6')
    supportEl.setAttribute('attrapable', 'id: toile-bd')
    salle.appendChild(supportEl)
    toileEl = document.createElement('a-plane')
    toileEl.setAttribute('class', 'cliquable')
    toileEl.setAttribute('width', '2.4')
    toileEl.setAttribute('height', '1.5')
    toileEl.setAttribute('material', { shader: 'flat', color: '#FFFFFF', side: 'double' })
    supportEl.appendChild(toileEl)
    // Un cadre fin derrière la toile, pour qu'on voie où elle commence.
    const cadre = document.createElement('a-plane')
    cadre.setAttribute('width', '2.46')
    cadre.setAttribute('height', '1.56')
    cadre.setAttribute('position', '0 0 -0.012')
    cadre.setAttribute('material', { shader: 'flat', color: '#56607A', side: 'double' })
    cadre.dataset.poignee = '1'
    supportEl.appendChild(cadre)
    toileEl.addEventListener('loaded', () => {
      const mat = toileEl.getObject3D('mesh') && toileEl.getObject3D('mesh').material
      if (!mat) return
      toileTex = new AFRAME.THREE.CanvasTexture(toileCanvas)
      toileTex.colorSpace = AFRAME.THREE.SRGBColorSpace
      mat.map = toileTex; mat.needsUpdate = true
    })
    // Curseur : une bague de la couleur et de la taille de la pointe, sur le support.
    const racine = supportEl.object3D
    curseur = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 32), new THREE.MeshBasicMaterial({ color: couleurToile, transparent: true, opacity: 0.9, depthTest: false }))
    curseur.visible = false
    racine.add(curseur)
    // L'axe de la symétrie : un fil cyan au milieu de la toile, seulement quand elle est active.
    axeSymetrie = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 1.5), new THREE.MeshBasicMaterial({ color: '#4FD1FF', transparent: true, opacity: 0.6 }))
    axeSymetrie.position.set(0, 0, 0.004)
    axeSymetrie.visible = symetrieOn
    racine.add(axeSymetrie)
    return toileEl
  }

  // Historique pour annuler : un trait tracé, ou l'effacement d'un calque.
  const HISTORIQUE_MAX = 30
  const annulations = []
  // Ce qu'on vient d'annuler sur la toile, pour le refaire (vidé dès qu'on dessine).
  const refaites = []
  // Chaque annulation de la toile garde une copie entière (1600 × 1000, environ 6 Mo) :
  // on n'en garde que 10, pour ne pas épuiser la mémoire du casque.
  const COPIES_TOILE_MAX = 10
  function noter(entree) {
    refaites.length = 0
    annulations.push(entree)
    if (annulations.length > HISTORIQUE_MAX) annulations.shift()
    let copies = annulations.filter((a) => a.t === 'toile').length
    for (let i = 0; copies > COPIES_TOILE_MAX && i < annulations.length; i++) {
      if (annulations[i].t === 'toile') { annulations.splice(i, 1); copies--; i-- }
    }
  }

  // ---- Atelier BD ---------------------------------------------------------------
  // Trois gestes de bande dessinée sur la toile : tracer les cases, poser une bulle,
  // enregistrer la planche en image pour l'emporter.

  // L'encre de la BD : noire sur papier, claire sur fond sombre.
  function encre() { return fondToile === 'papier' ? '#1A1A1A' : '#EAF0FA' }

  // Gabarits de cases, en fractions de la zone utile : [x, y, largeur, hauteur].
  const GABARITS = [
    { nom: 'aucune', cases: [] },
    { nom: '3 en bande', cases: [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]] },
    { nom: '4', cases: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
    { nom: '6', cases: [0, 1, 2].flatMap((c) => [[c / 3, 0, 1 / 3, 0.5], [c / 3, 0.5, 1 / 3, 0.5]]) },
    { nom: '1 grande + 2', cases: [[0, 0, 0.6, 1], [0.6, 0, 0.4, 0.5], [0.6, 0.5, 0.4, 0.5]] },
  ]
  const MARGE = 44
  const GOUTTIERE = 28
  let gabaritIdx = 0
  let gabaritEntree = null

  function dessinerCases(cases) {
    const g = toileCtx
    const W = TOILE_W - 2 * MARGE
    const H = TOILE_H - 2 * MARGE
    g.save()
    g.strokeStyle = encre()
    g.lineWidth = 6
    g.lineJoin = 'miter'
    cases.forEach(([x, y, w, h]) => {
      // La gouttière se partage entre deux cases voisines ; rien sur le bord de la planche.
      const x0 = MARGE + x * W + (x > 0 ? GOUTTIERE / 2 : 0)
      const y0 = MARGE + y * H + (y > 0 ? GOUTTIERE / 2 : 0)
      const x1 = MARGE + (x + w) * W - (x + w < 0.999 ? GOUTTIERE / 2 : 0)
      const y1 = MARGE + (y + h) * H - (y + h < 0.999 ? GOUTTIERE / 2 : 0)
      g.strokeRect(x0, y0, x1 - x0, y1 - y0)
    })
    g.restore()
  }

  // Passe au gabarit suivant. Tant qu'on n'a rien dessiné depuis, le gabarit précédent
  // est retiré d'abord : on fait défiler les choix sans les empiler.
  function casesSuivantes() {
    if (!toileCtx) return GABARITS[gabaritIdx].nom
    const dernier = annulations[annulations.length - 1]
    if (gabaritEntree && dernier === gabaritEntree) {
      toileCtx.drawImage(gabaritEntree.snap, 0, 0)
    } else {
      gabaritEntree = { t: 'toile', snap: copieToile() }
      noter(gabaritEntree)
      gabaritIdx = 0
    }
    gabaritIdx = (gabaritIdx + 1) % GABARITS.length
    dessinerCases(GABARITS[gabaritIdx].cases)
    if (toileTex) toileTex.needsUpdate = true
    sauverToile()
    return GABARITS[gabaritIdx].nom
  }

  // Bulles : la prochaine visée sur la toile pose une bulle à cet endroit.
  const BULLES = ['non', 'parole', 'pensée', 'cri']
  let bulleIdx = 0

  function bulle(sorte, cx, cy) {
    const g = toileCtx
    const rx = 170
    const ry = 95
    // La queue part vers le bas, du côté du centre de la planche (là où sont les personnages).
    const versGauche = cx > TOILE_W / 2 ? -1 : 1
    g.save()
    g.fillStyle = '#FFFFFF'
    // Contour noir franc : il arrête le pot de peinture, même sur le fond sombre.
    g.strokeStyle = '#000000'
    g.lineWidth = 5
    g.lineJoin = 'round'
    if (sorte === 'pensée') {
      // Un nuage : des ronds autour d'une ellipse, puis trois petits ronds en guise de queue.
      // Trait plus épais : le remplissage en recouvre la moitié intérieure.
      g.lineWidth = 9
      g.beginPath()
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2
        g.moveTo(cx + Math.cos(a) * rx * 0.82 + 46, cy + Math.sin(a) * ry * 0.78)
        g.arc(cx + Math.cos(a) * rx * 0.82, cy + Math.sin(a) * ry * 0.78, 46, 0, Math.PI * 2)
      }
      g.stroke()
      g.fill()
      g.beginPath(); g.ellipse(cx, cy, rx * 0.85, ry * 0.8, 0, 0, Math.PI * 2); g.fill()
      ;[[0.55, 22], [0.85, 14], [1.1, 9]].forEach(([d, r]) => {
        g.beginPath()
        g.arc(cx + versGauche * rx * 0.5 * d, cy + ry + 30 + d * 50, r, 0, Math.PI * 2)
        g.fill(); g.stroke()
      })
    } else if (sorte === 'cri') {
      // Une étoile en éclats.
      g.beginPath()
      const n = 18
      for (let k = 0; k <= n * 2; k++) {
        const a = (k / (n * 2)) * Math.PI * 2
        const f = k % 2 ? 0.72 : 1.08
        const x = cx + Math.cos(a) * rx * f
        const y = cy + Math.sin(a) * ry * f
        if (k === 0) g.moveTo(x, y); else g.lineTo(x, y)
      }
      g.closePath()
      g.fill(); g.stroke()
    } else {
      // Parole : une ellipse, puis une queue pointue qui en sort sans trait à la jonction.
      g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.stroke()
      const a = Math.PI / 2 - versGauche * 0.55
      const bord = (da) => [cx + Math.cos(a + da) * rx * 0.97, cy + Math.sin(a + da) * ry * 0.97]
      const [ax, ay] = bord(-0.17)
      const [bx, by] = bord(0.17)
      g.beginPath()
      g.moveTo(ax, ay)
      g.lineTo(cx + versGauche * rx * 0.8, cy + ry + 85)
      g.lineTo(bx, by)
      g.fill(); g.stroke()
    }
    g.restore()
    if (toileTex) toileTex.needsUpdate = true
  }

  // Pose la bulle choisie au point visé, puis revient au dessin normal à l'encre noire.
  function poserBulle(v) {
    noter({ t: 'toile', snap: copieToile() })
    const cx = Math.min(Math.max(v.x, 200), TOILE_W - 200)
    const cy = Math.min(Math.max(v.y, 120), TOILE_H - 220)
    bullesPosees.push({ x: cx, y: cy, sorte: BULLES[bulleIdx] })
    bulle(BULLES[bulleIdx], cx, cy)
    sauverToile()
    bulleIdx = 0
    choisirCouleur('#1A1A1A')
    if (window.DESSIN.surBullePosee) window.DESSIN.surBullePosee()
  }

  // Le jour local (jamais toISOString : en France le soir, il donne le lendemain).
  function jourLocal() {
    const d = new Date()
    const z = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
  }

  // Encrage : une fois le trait fini, on le redessine selon le pinceau choisi.
  // La plume, épaisse au milieu et effilée aux deux bouts (perfect-freehand, MIT) ;
  // le crayon, fin et granuleux ; le feutre, régulier. L'aérographe et la gomme
  // restent tels qu'on les a tracés.
  function encrer(e) {
    if (e.gomme || !e.entree || annulations[annulations.length - 1] !== e.entree) return
    const morceaux = e.morceaux.filter((m) => m.length >= 3)
    if (!morceaux.length || morceaux.length !== e.morceaux.length) return
    const avecReflet = (liste) => (e.symetrie ? liste.concat(liste.map((m) => m.map(([x, y]) => [TOILE_W - x, y]))) : liste)
    const forme = correctionOn && window.FORMES && morceaux.length === 1 ? window.FORMES.reconnaitre(morceaux[0]) : null
    if (forme) {
      toileCtx.drawImage(e.entree.snap, 0, 0)
      window.FORMES.tracer(toileCtx, forme, e.px, e.encre)
      if (e.symetrie) {
        const reflet = window.FORMES.reconnaitre(morceaux[0].map(([x, y]) => [TOILE_W - x, y]))
        if (reflet) window.FORMES.tracer(toileCtx, reflet, e.px, e.encre)
      }
      if (toileTex) toileTex.needsUpdate = true
      return
    }
    if (e.sorte === 'aero') return
    const tous = avecReflet(morceaux)
    if (e.sorte === 'crayon') { toileCtx.drawImage(e.entree.snap, 0, 0); tous.forEach((m) => crayon(m, e.px, e.encre)) }
    else if (e.sorte === 'feutre') { toileCtx.drawImage(e.entree.snap, 0, 0); tous.forEach((m) => feutre(m, e.px, e.encre)) }
    else {
      const pf = window.PerfectFreehand
      if (!pf) return
      toileCtx.drawImage(e.entree.snap, 0, 0)
      toileCtx.fillStyle = e.encre
      tous.forEach((m) => {
        const contour = pf.getStroke(m, {
          size: e.px * 1.5 + 2, thinning: 0.55, smoothing: 0.6, streamline: 0.45,
          simulatePressure: true, start: { taper: e.px * 4 }, end: { taper: e.px * 4 },
        })
        if (contour.length < 3) return
        toileCtx.beginPath()
        toileCtx.moveTo(contour[0][0], contour[0][1])
        for (let k = 1; k < contour.length; k++) toileCtx.lineTo(contour[k][0], contour[k][1])
        toileCtx.closePath()
        toileCtx.fill()
      })
    }
    if (toileTex) toileTex.needsUpdate = true
  }

  // Crayon : un trait fin, repassé deux fois avec un léger décalage, puis du grain
  // (de petits points) le long du trait, comme une mine sur du papier.
  function crayon(m, px, couleur) {
    const g = toileCtx
    const l = Math.max(1.2, px * 0.55)
    g.save()
    g.strokeStyle = couleur
    g.lineCap = 'round'; g.lineJoin = 'round'
    for (let passe = 0; passe < 2; passe++) {
      g.globalAlpha = 0.55
      g.lineWidth = l
      g.beginPath()
      m.forEach(([x, y], k) => {
        const dx = (Math.random() - 0.5) * l * 0.6, dy = (Math.random() - 0.5) * l * 0.6
        if (k) g.lineTo(x + dx, y + dy); else g.moveTo(x + dx, y + dy)
      })
      g.stroke()
    }
    g.fillStyle = couleur
    g.globalAlpha = 0.35
    for (let k = 1; k < m.length; k++) {
      const [x0, y0] = m[k - 1], [x1, y1] = m[k]
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2)
      for (let i = 0; i < n; i++) {
        const t = Math.random()
        g.fillRect(x0 + (x1 - x0) * t + (Math.random() - 0.5) * l * 2, y0 + (y1 - y0) * t + (Math.random() - 0.5) * l * 2, 1.2, 1.2)
      }
    }
    g.restore()
  }

  // Feutre : un seul trait régulier, un peu transparent (les passages se superposent).
  function feutre(m, px, couleur) {
    const g = toileCtx
    g.save()
    g.globalAlpha = 0.8
    g.strokeStyle = couleur
    g.lineWidth = px * 1.2 + 2
    g.lineCap = 'round'; g.lineJoin = 'round'
    g.beginPath()
    m.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.stroke()
    g.restore()
  }

  // ---- Texte des bulles ----
  // Sur ordinateur, on tape le texte, puis on vise la toile : il s'y écrit en capitales,
  // comme un lettrage de BD. Si toutes ses lettres ont été dessinées dans l'atelier de
  // police, c'est ta propre écriture qui sert. Sinon Comic Neue (ou Bangers pour un cri),
  // deux polices libres (OFL), servies avec le Hub.
  let champTexte = null
  // Les bulles posées sur la planche courante : un texte visé près de l'une d'elles s'y
  // centre, et prend sa voix (Bangers pour un cri).
  let bullesPosees = []
  function bulleProche(v) {
    let meilleure = null
    bullesPosees.forEach((b) => {
      const d = Math.hypot((v.x - b.x) / 190, (v.y - b.y) / 125)
      if (d <= 1 && (!meilleure || d < meilleure.d)) meilleure = { ...b, d }
    })
    return meilleure
  }
  // Au casque, le texte vient du clavier de la salle (texteCasque) ; sur ordinateur, du champ.
  let texteCasque = ''
  const champOuvert = () => !!(champTexte && champTexte.style.display !== 'none')
  const texteSource = () => (champOuvert() ? champTexte.value : texteCasque)
  const texteArme = () => !!texteSource().trim()

  function ouvrirTexte() {
    if (!champTexte) {
      champTexte = document.createElement('input')
      champTexte.type = 'text'
      champTexte.placeholder = 'Texte de la bulle, puis vise la toile'
      champTexte.maxLength = 120
      Object.assign(champTexte.style, {
        position: 'fixed', left: '50%', transform: 'translateX(-50%)', top: '12px', zIndex: '10', width: '420px',
        font: '18px Inter, system-ui, sans-serif', padding: '8px 12px', borderRadius: '10px',
        background: 'rgba(18,26,50,0.92)', color: '#EAF0FA', border: '1px solid rgba(255,209,102,0.7)',
      })
      champTexte.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fermerTexte() })
      document.body.appendChild(champTexte)
    }
    champTexte.style.display = 'block'
    champTexte.focus()
  }
  // Les polices du lettrage se chargent dès l'ouverture de l'atelier (ordinateur et casque).
  function chargerPolicesBD() {
    if (!document.fonts || !document.fonts.load) return
    document.fonts.load('700 40px "Comic Neue"').catch(() => {})
    document.fonts.load('40px Bangers').catch(() => {})
  }
  function fermerTexte() {
    texteCasque = ''
    if (champTexte) { champTexte.value = ''; champTexte.style.display = 'none' }
    if (window.DESSIN && window.DESSIN.surTexteFini) window.DESSIN.surTexteFini()
  }

  // Une lettre de ta police : ses morceaux, mis à l'échelle (cap = hauteur des capitales en px).
  function lettrePerso(ch, cap) {
    const pieces = glyphes2[ch]
    if (!pieces || !pieces.length) return null
    let minX = Infinity, maxX = -Infinity
    pieces.forEach((pts) => { for (let k = 0; k < pts.length; k += 3) { minX = Math.min(minX, pts[k]); maxX = Math.max(maxX, pts[k]) } })
    const ech = cap / HAUTEUR_CAP
    return { pieces, minX, ech, largeur: Math.max(maxX - minX, 0.05) * ech }
  }

  // Coupe le texte en lignes d'au plus « max » pixels.
  function couperLignes(mots, mesurer, max) {
    const lignes = []
    let ligne = ''
    mots.forEach((m) => {
      const essai = ligne ? ligne + ' ' + m : m
      if (ligne && mesurer(essai) > max) { lignes.push(ligne); ligne = m } else ligne = essai
    })
    if (ligne) lignes.push(ligne)
    return lignes
  }

  function poserTexte(v) {
    // Espace insécable avant ? ! : ; pour ne jamais laisser la ponctuation seule en début de ligne.
    const texte = texteSource().trim().toUpperCase().replace(/\s+/g, ' ').replace(/ ([?!:;])/g, '\u00A0$1')
    noter({ t: 'toile', snap: copieToile() })
    const proche = bulleProche(v)
    if (proche) v = { x: proche.x, y: proche.y }
    const g = toileCtx
    const cap = 28
    const inter = cap * 1.55
    const max = proche && proche.sorte === 'cri' ? 230 : 260
    const mots = texte.split(' ')
    const perso = texte.replace(/[\s\u00A0.,!?:;'’-]/g, '').split('').every((ch) => lettrePerso(ch, cap))
    g.save()
    // Dans une bulle, le texte est toujours noir ; ailleurs (un récitatif), à la couleur choisie.
    const encreTexte = proche ? '#1A1A1A' : couleurToile
    g.fillStyle = encreTexte
    g.strokeStyle = encreTexte
    if (perso) {
      // Ta propre écriture : chaque lettre redessinée trait par trait.
      const esp = cap * 0.22
      const largeurMot = (m) => m.split('').reduce((t, ch) => t + (lettrePerso(ch, cap) ? lettrePerso(ch, cap).largeur : cap * 0.4) + esp, 0)
      const mesurer = (l) => l.split(' ').reduce((t, m) => t + largeurMot(m), 0) + (l.split(' ').length - 1) * cap * 0.5
      const lignes = couperLignes(mots, mesurer, max)
      g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round'
      lignes.forEach((l, i) => {
        let x = v.x - mesurer(l) / 2
        const yBase = v.y + (i - (lignes.length - 1) / 2) * inter + cap / 2
        l.split('').forEach((ch) => {
          const lp = lettrePerso(ch, cap)
          if (!lp) {
            if (ch !== ' ') { g.font = `700 ${cap * 1.35}px "Comic Neue", Inter, sans-serif`; g.fillText(ch, x, yBase) }
            x += ch === ' ' ? cap * 0.5 : cap * 0.4 + esp
            return
          }
          lp.pieces.forEach((pts) => {
            g.beginPath()
            for (let k = 0; k < pts.length; k += 3) {
              const px = x + (pts[k] - lp.minX) * lp.ech
              const py = yBase - pts[k + 1] * lp.ech
              if (k === 0) g.moveTo(px, py); else g.lineTo(px, py)
            }
            g.stroke()
          })
          x += lp.largeur + esp
        })
      })
    } else {
      const cri = !!(proche && proche.sorte === 'cri')
      g.font = cri ? `${cap * 1.6}px Bangers, Impact, sans-serif` : `700 ${cap * 1.35}px "Comic Neue", Inter, sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const lignes = couperLignes(mots, (l) => g.measureText(l).width, max)
      lignes.forEach((l, i) => g.fillText(l, v.x, v.y + (i - (lignes.length - 1) / 2) * inter))
    }
    g.restore()
    if (toileTex) toileTex.needsUpdate = true
    sauverToile()
    fermerTexte()
  }

  // Pot de peinture : remplit la zone visée (pixels de couleur proche, reliés entre eux)
  // avec la couleur choisie. Les traits d'encre arrêtent la couleur, comme une case.
  const TOLERANCE = 28
  function remplir(v) {
    const x0 = Math.floor(v.x)
    const y0 = Math.floor(v.y)
    if (x0 < 0 || y0 < 0 || x0 >= TOILE_W || y0 >= TOILE_H) return false
    const img = toileCtx.getImageData(0, 0, TOILE_W, TOILE_H)
    const d = img.data
    const i0 = (y0 * TOILE_W + x0) * 4
    const [r0, g0, b0] = [d[i0], d[i0 + 1], d[i0 + 2]]
    // La couleur telle qu'écrite (sRGB), sans passer par THREE.Color qui la linéarise.
    const hex = parseInt(couleurToile.replace('#', '').slice(0, 6), 16)
    const [r1, g1, b1] = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]
    // Déjà de cette couleur : rien à faire (sinon la boucle ne finirait pas de repeindre).
    if (Math.abs(r0 - r1) + Math.abs(g0 - g1) + Math.abs(b0 - b1) < 6) return false
    const proche = (i) => Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) <= TOLERANCE
    const vu = new Uint8Array(TOILE_W * TOILE_H)
    const pile = [x0, y0]
    noter({ t: 'toile', snap: copieToile() })
    while (pile.length) {
      const y = pile.pop()
      let x = pile.pop()
      // Balayage par lignes : on file à gauche puis à droite, en notant les voisins du dessus et du dessous.
      while (x > 0 && !vu[y * TOILE_W + x - 1] && proche((y * TOILE_W + x - 1) * 4)) x--
      let hautOk = false
      let basOk = false
      for (; x < TOILE_W; x++) {
        const k = y * TOILE_W + x
        if (vu[k] || !proche(k * 4)) break
        vu[k] = 1
        d[k * 4] = r1; d[k * 4 + 1] = g1; d[k * 4 + 2] = b1; d[k * 4 + 3] = 255
        if (y > 0) {
          const h = k - TOILE_W
          const ok = !vu[h] && proche(h * 4)
          if (ok && !hautOk) pile.push(x, y - 1)
          hautOk = ok
        }
        if (y < TOILE_H - 1) {
          const b = k + TOILE_W
          const ok = !vu[b] && proche(b * 4)
          if (ok && !basOk) pile.push(x, y + 1)
          basOk = ok
        }
      }
    }
    // Les bords lissés des traits gardent un liseré : on l'avale d'un pixel autour de la zone.
    for (let y = 1; y < TOILE_H - 1; y++) {
      for (let x = 1; x < TOILE_W - 1; x++) {
        const k = y * TOILE_W + x
        if (vu[k] || !(vu[k - 1] || vu[k + 1] || vu[k - TOILE_W] || vu[k + TOILE_W])) continue
        const i = k * 4
        if (Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) <= TOLERANCE * 1.6) {
          d[i] = (d[i] + r1) >> 1; d[i + 1] = (d[i + 1] + g1) >> 1; d[i + 2] = (d[i + 2] + b1) >> 1
        }
      }
    }
    toileCtx.putImageData(img, 0, 0)
    if (toileTex) toileTex.needsUpdate = true
    sauverToile()
    return true
  }

  function telecharger(canvas, nom) {
    const a = document.createElement('a')
    a.download = nom
    a.href = canvas.toDataURL('image/png')
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  // Emporter : toute l'histoire en une seule image, les planches l'une sous l'autre.
  // Une planche jamais dessinée est laissée de côté. Renvoie une promesse du nombre de planches.
  function enregistrerPlanche() {
    if (!toileCanvas) return Promise.resolve(0)
    sauverToile()
    const charger = (n) => new Promise((ok) => {
      if (n === page) { ok(toileCanvas); return }
      let brut = null
      try { brut = localStorage.getItem(clePage(n)) } catch (e) { /* stockage indisponible */ }
      if (!brut) { ok(null); return }
      const img = new Image()
      img.onload = () => ok(img)
      img.onerror = () => ok(null)
      img.src = brut
    })
    return Promise.all(Array.from({ length: PLANCHES_MAX }, (_, n) => charger(n))).then((images) => {
      const pleines = images.filter(Boolean)
      const ESP = 40
      const c = document.createElement('canvas')
      c.width = TOILE_W + 2 * ESP
      c.height = pleines.length * (TOILE_H + ESP) + ESP
      const g = c.getContext('2d')
      g.fillStyle = fondToile === 'papier' ? '#FFFFFF' : '#0B1020'
      g.fillRect(0, 0, c.width, c.height)
      pleines.forEach((im, k) => g.drawImage(im, ESP, ESP + k * (TOILE_H + ESP), TOILE_W, TOILE_H))
      telecharger(c, pleines.length > 1 ? `histoire-${jourLocal()}.png` : `planche-${jourLocal()}.png`)
      return pleines.length
    }).catch((e) => {
      console.warn('[hub] planche non enregistrée', e)
      return 0
    })
  }

  AFRAME.registerComponent('trait-manette', {
    init() {
      this.trait = null
      this.enfonce = false
      this.onDown = () => {
        if (!window.__hub || window.__hub.salles() !== 'dessin') return
        // Un panneau visé ou tenu a la priorité : pas de trait.
        if (this.el.__panneaux && this.el.__panneaux.size) return
        // Palette : un clic prend la couleur visée.
        const r0 = this.el.components.raycaster
        const premier = r0 && r0.intersections && r0.intersections[0]
        const surPalette = premier && premier.object && premier.object.el && premier.object.el.palette && premier.uv ? premier : null
        if (surPalette) { const c = couleurPalette(surPalette.uv); if (c) choisirCouleur(c); return }
        // Mode Police : on dessine la lettre sur la planche, et nulle part ailleurs.
        if (policeOn) {
          const pv = visee(this.el, plancheEl)
          if (pv) {
            this.surPlanche = { piece: [], pieces: [], dernier: null, lettre: ALPHABET[lettreIdx] }
            pointPlanche(this.surPlanche, pv)
          }
          return
        }
        // Toile : on dessine sur la surface.
        // (Pas avec « Air : oui », où l'on dessine dans l'air partout : la toile est alors inactive.)
        const v0 = modeAirOn ? null : visee(this.el)
        if (v0 && toileCtx && bulleIdx > 0) { poserBulle(v0); return }
        if (v0 && toileCtx && texteArme()) { poserTexte(v0); return }
        if (v0 && toileCtx && outil === 'remplir') { remplir(v0); return }
        if (v0 && toileCtx && outil === 'pipette') {
          const px = toileCtx.getImageData(Math.floor(v0.x), Math.floor(v0.y), 1, 1).data
          choisirCouleur('#' + [px[0], px[1], px[2]].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase())
          outil = 'pinceau'
          gommeOn = false
          if (window.DESSIN.surEtat) window.DESSIN.surEtat()
          return
        }
        if (v0 && toileCtx && OUTILS_FORMES.includes(outil)) {
          const entree = { t: 'toile', snap: copieToile() }
          noter(entree)
          this.surForme = { a: [v0.x, v0.y], entree, encre: couleurToile, px: PINCEAUX_PX[tailleIdx], symetrie: symetrieOn }
          return
        }
        if (v0 && toileCtx) {
          const entree = { t: 'toile', snap: copieToile() }
          noter(entree)
          this.surToile = {
            dernier: null, entree, morceaux: [[[v0.x, v0.y]]], encre: encreTrait(), px: tailleTrait(), gomme: gommeOn,
            sorte: pinceauSorte, symetrie: symetrieOn, lisse: { x: v0.x, y: v0.y },
          }
          toucher(this.surToile, null, v0)
          this.surToile.dernier = v0
          return
        }
        // Un bouton visé a la priorité : on ne commence pas de trait sur lui.
        const r = this.el.components.raycaster
        const vise = !!(r && r.intersectedEls && r.intersectedEls.some((e) => e !== toileEl && e.classList.contains('cliquable')))
        if (vise) return
        // Dessiner dans l'air est une option : par défaut on dessine sur la toile.
        if (!modeAirOn) return
        const calque = calques[actif]
        if (!calque.visible) return // calque caché : on ne dessine pas dedans
        const groupe = groupeDe(actif)
        if (!groupe) return
        this.enfonce = true
        this.trait = nouveauTrait(window.DESSIN.couleur, TAILLES[tailleIdx].r)
        groupe.add(this.trait.ligne)
      }
      this.onUp = () => {
        if (this.surForme) { this.surForme = null; sauverToile(); return }
        if (this.surToile) { encrer(this.surToile); this.surToile = null; sauverToile(); return }
        if (this.surPlanche) {
          const e = this.surPlanche
          this.surPlanche = null
          fermerPiece(e)
          if (e.pieces.length) {
            glyphes2[e.lettre] = (glyphes2[e.lettre] || []).concat(e.pieces)
            sauverPolice()
            if (apercuVisible) construireApercu()
          }
          return
        }
        if (this.trait) {
          noter({ t: 'trait', groupe: this.trait.ligne.parent, ligne: this.trait.ligne })
          sauver()
        }
        this.enfonce = false
        this.trait = null
      }
      this.el.addEventListener('triggerdown', this.onDown)
      this.el.addEventListener('triggerup', this.onUp)
    },
    tick() {
      // La pointe se voit dès qu'on vise la toile, avant d'appuyer.
      if (policeOn && plancheEl && window.__hub && window.__hub.salles() === 'dessin') {
        const v = visee(this.el, plancheEl)
        pointe(this.el, v ? v.point : null, 14)
        if (this.surPlanche) {
          if (v) pointPlanche(this.surPlanche, v)
          else fermerPiece(this.surPlanche)
        }
        return
      }
      if (toileEl && window.__hub && window.__hub.salles() === 'dessin') {
        const v = modeAirOn ? null : visee(this.el)
        pointe(this.el, v ? v.point : null, tailleTrait())
        if (this.surForme) {
          // La forme suit la main : on repart de la toile d'avant, à chaque image.
          if (v) {
            const f = this.surForme
            toileCtx.drawImage(f.entree.snap, 0, 0)
            window.FORMES.tracer(toileCtx, window.FORMES.formeOutil(outil, f.a, [v.x, v.y]), f.px, f.encre)
            if (f.symetrie) window.FORMES.tracer(toileCtx, window.FORMES.formeOutil(outil, [TOILE_W - f.a[0], f.a[1]], [TOILE_W - v.x, v.y]), f.px, f.encre)
            if (toileTex) toileTex.needsUpdate = true
          }
          return
        }
        if (this.surToile) {
          const e = this.surToile
          const m = e.morceaux
          if (v) {
            // Lissage : la pointe rattrape la main petit à petit.
            let p = v
            if (lissageOn) {
              if (!e.dernier) { e.lisse.x = v.x; e.lisse.y = v.y }
              e.lisse.x += (v.x - e.lisse.x) * LISSAGE
              e.lisse.y += (v.y - e.lisse.y) * LISSAGE
              p = { x: e.lisse.x, y: e.lisse.y }
            }
            toucher(e, e.dernier, p)
            if (!e.dernier) m.push([])
            m[m.length - 1].push([p.x, p.y])
            e.dernier = p
          } else {
            e.dernier = null
          }
          return
        }
      } else if (this.surToile) {
        this.surToile = null
      }
      if (!this.enfonce || !this.trait) return
      const t = this.trait
      if (t.n >= MAX_POINTS) { this.enfonce = false; return } // trait trop long : on s'arrête
      const p = new THREE.Vector3()
      this.el.object3D.getWorldPosition(p)
      const racine = document.getElementById('salle-dessin').object3D
      racine.worldToLocal(p)
      if (t.dernier && t.dernier.distanceTo(p) < PAS_MIN) return
      ajouterPoint(t, p)
    },
    remove() {
      this.el.removeEventListener('triggerdown', this.onDown)
      this.el.removeEventListener('triggerup', this.onUp)
    },
  })

  // Efface tous les traits de la salle.
  window.DESSIN = {
    COULEURS,
    couleur: COULEURS[0],
    planche,
    calqueActif() { return calques[actif] },
    calqueSuivant() {
      actif = (actif + 1) % calques.length
      return calques[actif]
    },
    basculerVisible() {
      const c = calques[actif]
      c.visible = !c.visible
      if (c.groupe) c.groupe.visible = c.visible
      sauver()
      return c
    },
    restaurer,
    toile,
    palette,
    couleurToile() { return couleurToile },
    // Fond de la toile : sombre ou papier. Repeint toute la toile (annulable).
    basculerFond() {
      if (!toileCtx) return fondToile
      noter({ t: 'toile', snap: copieToile() })
      fondToile = fondToile === 'sombre' ? 'papier' : 'sombre'
      toileCtx.fillStyle = FONDS[fondToile]
      toileCtx.fillRect(0, 0, TOILE_W, TOILE_H)
      if (toileTex) toileTex.needsUpdate = true
      try { localStorage.setItem(FOND_CLE, fondToile) } catch (e) { /* stockage indisponible */ }
      sauverToile()
      return fondToile
    },
    // Dessin dans l'air : désactivé par défaut. Sans argument, bascule.
    airActif(v) {
      modeAirOn = v === undefined ? !modeAirOn : !!v
      return modeAirOn
    },
    casesSuivantes,
    enregistrerPlanche,
    // Planches : -1 ou +1. Renvoie le numéro affiché (1 à PLANCHES_MAX).
    page(sens) { return changerPage(sens || 0) + 1 },
    PLANCHES_MAX,
    // Gomme : bascule, et renvoie si elle est active.
    // Outil suivant : pinceau -> gomme -> remplir -> pinceau. Renvoie son nom.
    outilSuivant() {
      outil = OUTILS_TOILE[(OUTILS_TOILE.indexOf(outil) + 1) % OUTILS_TOILE.length]
      gommeOn = outil === 'gomme'
      return outil
    },
    outil() { return outil },
    // Un outil précis, depuis la boîte à outils.
    choisirOutil(nom) {
      if (!OUTILS_TOILE.includes(nom)) return outil
      outil = nom
      gommeOn = nom === 'gomme'
      if (window.DESSIN.surEtat) window.DESSIN.surEtat()
      return outil
    },
    OUTILS_TOILE,
    PINCEAUX_SORTES,
    // Un pinceau (plume, crayon, feutre, aero) : il reprend aussi l'outil pinceau.
    choisirPinceau(nom) {
      if (PINCEAUX_SORTES.includes(nom)) pinceauSorte = nom
      outil = 'pinceau'
      gommeOn = false
      if (window.DESSIN.surEtat) window.DESSIN.surEtat()
      return pinceauSorte
    },
    pinceau() { return pinceauSorte },
    // Symétrie miroir (axe vertical au milieu de la toile) : sans argument, bascule.
    symetrie(v) {
      symetrieOn = v === undefined ? !symetrieOn : !!v
      if (axeSymetrie) axeSymetrie.visible = symetrieOn
      return symetrieOn
    },
    symetrieActive() { return symetrieOn },
    // Lissage du trait : sans argument, bascule.
    lissage(v) { lissageOn = v === undefined ? !lissageOn : !!v; return lissageOn },
    lissageActive() { return lissageOn },
    // Refait ce qu'on vient d'annuler sur la toile.
    refaire() {
      const e = refaites.pop()
      if (!e || !toileCtx) return false
      annulations.push({ t: 'toile', snap: copieToile() })
      toileCtx.clearRect(0, 0, TOILE_W, TOILE_H)
      toileCtx.drawImage(e.snap, 0, 0)
      if (toileTex) toileTex.needsUpdate = true
      sauverToile()
      return true
    },
    peutRefaire() { return refaites.length > 0 },
    // Correction automatique des traits : sans argument, bascule. Retenue.
    correction(v) {
      correctionOn = v === undefined ? !correctionOn : !!v
      try { localStorage.setItem(CORRECTION_CLE, correctionOn ? 'oui' : 'non') } catch (e) { /* stockage indisponible */ }
      return correctionOn
    },
    correctionActive() { return correctionOn },
    // La taille du pinceau, par son rang (0 fin, 1 moyen, 2 gros).
    choisirTaille(i) { if (TAILLES[i]) tailleIdx = i; return TAILLES[tailleIdx].nom },
    taille() { return tailleIdx },
    // Clavier du casque : ajoute une lettre, efface la dernière, ou renvoie le texte.
    taper(ch) {
      if (ch === '⌫') texteCasque = texteCasque.slice(0, -1)
      else if (texteCasque.length < 120) texteCasque += ch
      return texteCasque
    },
    texteTape() { return texteCasque },
    fermerTexte,
    surTexteFini: null,
    // Texte : 'ordinateur' (le champ est ouvert, on vise ensuite la toile) ou 'casque'.
    texte() {
      const scene = document.querySelector('a-scene')
      if (scene && scene.is && scene.is('vr-mode')) return 'casque'
      ouvrirTexte()
      return 'ordinateur'
    },
    surEtat: null,
    // Bulle suivante : non -> parole -> pensée -> cri -> non. La prochaine visée la pose.
    bulleSuivante() {
      bulleIdx = (bulleIdx + 1) % BULLES.length
      return BULLES[bulleIdx]
    },
    bulle() { return BULLES[bulleIdx] },
    surBullePosee: null,
    // Efface toute la toile (fond sombre), et garde l'effacement dans l'historique.
    effacerToile() {
      if (!toileCtx) return false
      noter({ t: 'toile', snap: copieToile() })
      toileCtx.fillStyle = FONDS[fondToile]
      toileCtx.fillRect(0, 0, TOILE_W, TOILE_H)
      if (toileTex) toileTex.needsUpdate = true
      bullesPosees = []
      sauverToile()
      return true
    },
    // Aperçu : écrit le mot courant avec les tracés de la police. Un second appel l'efface.
    apercu() {
      apercuVisible = !apercuVisible
      construireApercu()
      return apercuVisible
    },
    // Change le mot écrit dans l'aperçu (saisi au clavier) et le réaffiche s'il est visible.
    fixerMot(mot) {
      const propre = String(mot || '').toUpperCase().replace(/[^A-Z ]/g, '').slice(0, 24)
      motCourant = propre || 'HORIZON'
      construireApercu()
      return motCourant
    },
    // Ouvre le champ de saisie du mot (un champ au-dessus de la page, sur ordinateur).
    saisirMot() {
      // En session VR (casque), pas de champ au clavier : on le dit, sans toucher au focus.
      const scene = document.querySelector('a-scene')
      const casque = !!(scene && scene.is && scene.is('vr-mode'))
      if (casque) return 'casque'
      try {
        ouvrirChamp()
      } catch (e) {
        console.warn('[hub] saisie du mot impossible', e)
        return 'erreur'
      }
      return 'ordinateur'
    },
    // Cycle : arrêt -> A -> B -> ... -> Z -> arrêt. Renvoie le libellé à afficher.
    policeSuivante() {
      if (!policeOn) { policeOn = true; lettreIdx = 0 }
      else if (lettreIdx < ALPHABET.length - 1) lettreIdx++
      else policeOn = false
      montrerLettre()
      return policeOn ? 'Police : ' + ALPHABET[lettreIdx] : 'Police : arrêt'
    },
    // Passe à la taille de pinceau suivante, et renvoie son nom.
    tailleSuivante() {
      tailleIdx = (tailleIdx + 1) % TAILLES.length
      return TAILLES[tailleIdx].nom
    },
    couleurSuivante() {
      const i = COULEURS.indexOf(window.DESSIN.couleur)
      window.DESSIN.couleur = COULEURS[(i + 1) % COULEURS.length]
      return window.DESSIN.couleur
    },
    // Efface les traits du calque actif seulement.
    effacer() {
      if (policeOn) {
        delete glyphes[ALPHABET[lettreIdx]]
        delete glyphes2[ALPHABET[lettreIdx]]
        sauverPolice()
        montrerLettre()
        if (apercuVisible) construireApercu()
        return
      }
      const c = calques[actif]
      if (!c.groupe) return
      const lignes = c.groupe.children.slice()
      if (!lignes.length) return
      noter({ t: 'effacer', groupe: c.groupe, lignes })
      lignes.forEach((l) => c.groupe.remove(l))
      sauver()
    },
    // Annule la dernière action : un trait disparaît, ou un effacement est rendu.
    annuler() {
      if (policeOn) {
        // Sur la planche : on retire le dernier morceau tracé de la lettre.
        const l = ALPHABET[lettreIdx]
        const liste = glyphes2[l]
        if (!liste || !liste.length) return false
        liste.pop()
        if (!liste.length) delete glyphes2[l]
        sauverPolice()
        dessinerPlanche()
        if (apercuVisible) construireApercu()
        return true
      }
      const e = annulations.pop()
      if (!e) return false
      if (e.t === 'toile') {
        refaites.push({ t: 'toile', snap: copieToile() })
        if (refaites.length > COPIES_TOILE_MAX) refaites.shift()
        toileCtx.clearRect(0, 0, TOILE_W, TOILE_H)
        toileCtx.drawImage(e.snap, 0, 0)
        if (toileTex) toileTex.needsUpdate = true
        sauverToile()
        return true
      }
      if (e.t === 'trait') {
        if (e.groupe) e.groupe.remove(e.ligne)
        liberer(e.ligne)
      } else {
        e.lignes.forEach((l) => e.groupe.add(l))
      }
      sauver()
      return true
    },
  }
})()
