/* Le Hub d'Horizon Ouvert : une tour de contrôle calme, avec des portails.
 *
 * Tout le texte est dessiné sur des toiles (canvas) : les polices intégrées
 * d'A-Frame n'ont pas les accents français. Aucune donnée personnelle ici :
 * les nouvelles viennent de /api/actualites (flux publics).
 *
 * Choix de confort : on ne se déplace pas dans une salle, on y est posé.
 * Changer de salle = un fondu, jamais un glissement (pas de mal des transports).
 */
/* global AFRAME, THREE */
(function () {
  'use strict'

  const C = {
    nuit: '#10151f',
    ardoise: '#1c2433',
    ardoiseClaire: '#273247',
    or: '#e8b86d',
    texte: '#f3efe6',
    doux: '#a7b0bf',
    eteint: '#5d6676',
  }
  const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
  const SERIF = 'Georgia, "Times New Roman", serif'
  const PPM = 512 // pixels par mètre sur les toiles

  // ---------------------------------------------------------------------------
  // Toiles : un plan dont la texture est dessinée en 2D.
  // ---------------------------------------------------------------------------

  const DESSINS = {}

  AFRAME.registerComponent('toile', {
    schema: {
      w: { type: 'number', default: 1 },
      h: { type: 'number', default: 0.5 },
      dessin: { type: 'string' },
      forme: { type: 'string', default: 'plan' }, // plan | disque
    },
    init() {
      this.canvas = document.createElement('canvas')
      this.canvas.width = Math.round(this.data.w * PPM)
      this.canvas.height = Math.round(this.data.h * PPM)
      this.texture = new THREE.CanvasTexture(this.canvas)
      this.texture.colorSpace = THREE.SRGBColorSpace
      this.texture.anisotropy = 4
      const geo = this.data.forme === 'disque'
        ? new THREE.CircleGeometry(this.data.w / 2, 64)
        : new THREE.PlaneGeometry(this.data.w, this.data.h)
      const mat = new THREE.MeshBasicMaterial({ map: this.texture, transparent: true })
      this.el.setObject3D('mesh', new THREE.Mesh(geo, mat))
      this.redessiner()
    },
    redessiner() {
      const ctx = this.canvas.getContext('2d')
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
      const f = DESSINS[this.data.dessin]
      if (f) f(ctx, this.canvas.width, this.canvas.height, this.el.donnees || {})
      this.texture.needsUpdate = true
    },
    remove() {
      this.el.removeObject3D('mesh')
      this.texture.dispose()
    },
  })

  // Léger grossissement au survol (souris ou rayon de la manette).
  AFRAME.registerComponent('survol', {
    init() {
      const o = this.el.object3D
      const base = o.scale.clone()
      this.el.addEventListener('mouseenter', () => o.scale.copy(base).multiplyScalar(1.05))
      this.el.addEventListener('mouseleave', () => o.scale.copy(base))
    },
  })

  function rect(ctx, x, y, w, h, r, fond, trait) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
    if (fond) { ctx.fillStyle = fond; ctx.fill() }
    if (trait) { ctx.strokeStyle = trait; ctx.lineWidth = 3; ctx.stroke() }
  }

  // Écrit un texte sur plusieurs lignes ; renvoie le y suivant.
  function paragraphe(ctx, texte, x, y, largeur, interligne, maxLignes) {
    const mots = String(texte || '').split(/\s+/).filter(Boolean)
    let ligne = ''
    let n = 0
    for (let i = 0; i < mots.length; i++) {
      const essai = ligne ? ligne + ' ' + mots[i] : mots[i]
      if (ctx.measureText(essai).width > largeur && ligne) {
        n++
        if (n === maxLignes) {
          let fin = ligne
          while (ctx.measureText(fin + '…').width > largeur && fin.length) fin = fin.slice(0, -1)
          ctx.fillText(fin.trimEnd() + '…', x, y)
          return y + interligne
        }
        ctx.fillText(ligne, x, y)
        y += interligne
        ligne = mots[i]
      } else {
        ligne = essai
      }
    }
    if (ligne) { ctx.fillText(ligne, x, y); y += interligne }
    return y
  }

  function plaque(parent, { w, h, dessin, donnees, position, rotation, clic, forme }) {
    const el = document.createElement('a-entity')
    el.donnees = donnees || {}
    el.setAttribute('toile', { w, h, dessin, forme: forme || 'plan' })
    if (position) el.setAttribute('position', position)
    if (rotation) el.setAttribute('rotation', rotation)
    if (clic) {
      el.dataset.clic = '1'
      el.setAttribute('survol', '')
      el.addEventListener('click', clic)
    }
    parent.appendChild(el)
    return el
  }

  function maj(el, donnees) {
    el.donnees = Object.assign(el.donnees || {}, donnees)
    const t = el.components && el.components.toile
    if (t) t.redessiner()
    else el.addEventListener('loaded', () => el.components.toile.redessiner(), { once: true })
  }

  // Position sur un cercle autour de la personne, tournée vers elle.
  function surCercle(angleDeg, rayon, y) {
    const a = THREE.MathUtils.degToRad(angleDeg)
    return {
      position: { x: Math.sin(a) * rayon, y, z: -Math.cos(a) * rayon },
      rotation: { x: 0, y: -angleDeg, z: 0 },
    }
  }

  // ---------------------------------------------------------------------------
  // Dessins
  // ---------------------------------------------------------------------------

  DESSINS.titre = (ctx, W, H, d) => {
    ctx.textAlign = 'center'
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.36}px ${SERIF}`
    ctx.fillText('Le Hub', W / 2, H * 0.4)
    ctx.fillStyle = C.or
    ctx.font = `${H * 0.13}px ${SANS}`
    ctx.fillText('Voir clairement. Discerner sereinement. Garder le cap.', W / 2, H * 0.64)
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.11}px ${SANS}`
    ctx.fillText(d.date || '', W / 2, H * 0.86)
  }

  DESSINS.portail = (ctx, W, H, d) => {
    const g = ctx.createRadialGradient(W / 2, H / 2, W * 0.05, W / 2, H / 2, W / 2)
    if (d.actif) {
      g.addColorStop(0, d.teinte || '#f6dcae')
      g.addColorStop(0.55, 'rgba(232,184,109,0.35)')
      g.addColorStop(1, 'rgba(28,36,51,0.9)')
    } else {
      g.addColorStop(0, 'rgba(93,102,118,0.35)')
      g.addColorStop(1, 'rgba(28,36,51,0.85)')
    }
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = d.actif ? C.nuit : C.doux
    ctx.font = `${W * 0.32}px ${SANS}`
    ctx.fillText(d.signe || '', W / 2, H / 2)
  }

  DESSINS.etiquette = (ctx, W, H, d) => {
    rect(ctx, 4, 4, W - 8, H - 8, H * 0.22, 'rgba(16,21,31,0.82)', d.actif ? C.or : null)
    ctx.textAlign = 'center'
    ctx.fillStyle = d.actif ? C.texte : C.doux
    ctx.font = `600 ${H * 0.36}px ${SANS}`
    ctx.fillText(d.nom, W / 2, H * 0.46)
    ctx.fillStyle = d.actif ? C.or : C.eteint
    ctx.font = `${H * 0.24}px ${SANS}`
    ctx.fillText(d.actif ? d.sous : 'Bientôt', W / 2, H * 0.8)
  }

  DESSINS.bouton = (ctx, W, H, d) => {
    rect(ctx, 4, 4, W - 8, H - 8, H * 0.4, d.plein ? C.or : 'rgba(16,21,31,0.85)', C.or)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = d.plein ? C.nuit : C.texte
    ctx.font = `600 ${H * 0.42}px ${SANS}`
    ctx.fillText(d.texte, W / 2, H / 2 + 2)
  }

  DESSINS.entete = (ctx, W, H, d) => {
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.5}px ${SANS}`
    ctx.fillText(d.texte.toUpperCase(), 12, H * 0.62)
    ctx.fillStyle = C.or
    ctx.fillRect(12, H * 0.86, W - 24, 3)
  }

  DESSINS.bandeau = (ctx, W, H, d) => {
    ctx.textAlign = 'center'
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.34}px ${SERIF}`
    ctx.fillText(d.titre, W / 2, H * 0.42)
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.2}px ${SANS}`
    ctx.fillText(d.sous || '', W / 2, H * 0.8)
  }

  DESSINS.carte = (ctx, W, H, d) => {
    rect(ctx, 4, 4, W - 8, H - 8, 22, d.vide ? 'rgba(28,36,51,0.55)' : 'rgba(28,36,51,0.92)', d.lue ? C.eteint : null)
    const m = 26
    if (d.vide) {
      ctx.fillStyle = C.doux
      ctx.font = `italic ${H * 0.13}px ${SANS}`
      paragraphe(ctx, d.vide, m, H * 0.45, W - 2 * m, H * 0.17, 2)
      return
    }
    ctx.fillStyle = d.lue ? C.doux : C.texte
    ctx.font = `600 ${H * 0.135}px ${SERIF}`
    paragraphe(ctx, d.titre, m, H * 0.27, W - 2 * m, H * 0.165, 3)
    ctx.fillStyle = C.or
    ctx.font = `${H * 0.095}px ${SANS}`
    ctx.fillText([d.source, ilYa(d.publie)].filter(Boolean).join(' · '), m, H * 0.88)
  }

  DESSINS.lecture = (ctx, W, H, d) => {
    rect(ctx, 4, 4, W - 8, H - 8, 28, 'rgba(16,21,31,0.96)', C.or)
    const m = 48
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `${H * 0.045}px ${SANS}`
    ctx.fillText([d.source, ilYa(d.publie)].filter(Boolean).join(' · '), m, H * 0.11)
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.072}px ${SERIF}`
    let y = paragraphe(ctx, d.titre, m, H * 0.22, W - 2 * m, H * 0.085, 3)
    ctx.fillStyle = '#d9dde4'
    ctx.font = `${H * 0.05}px ${SERIF}`
    paragraphe(ctx, d.resume || 'Pas de résumé dans le flux : ouvre l’article pour le lire.', m, y + H * 0.04, W - 2 * m, H * 0.068, 8)
  }

  DESSINS.texte = (ctx, W, H, d) => {
    ctx.textAlign = 'center'
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.2}px ${SERIF}`
    ctx.fillText(d.titre, W / 2, H * 0.3)
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.12}px ${SANS}`
    paragraphe(ctx, d.texte, W / 2, H * 0.58, W * 0.84, H * 0.16, 3)
  }

  function ilYa(iso) {
    if (!iso) return ''
    const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
    if (!Number.isFinite(min) || min < 0) return ''
    if (min < 60) return `il y a ${Math.max(min, 1)} min`
    if (min < 60 * 24) return `il y a ${Math.round(min / 60)} h`
    return `il y a ${Math.round(min / 1440)} j`
  }

  // ---------------------------------------------------------------------------
  // Ciels : un dégradé par salle (équirectangulaire, l'horizon au milieu).
  // ---------------------------------------------------------------------------

  function ciel(arrets) {
    const c = document.createElement('canvas')
    c.width = 8
    c.height = 512
    const ctx = c.getContext('2d')
    const g = ctx.createLinearGradient(0, 0, 0, 512)
    arrets.forEach(([p, col]) => g.addColorStop(p, col))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 8, 512)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }

  const CIELS = {
    hub: () => ciel([[0, '#0b1120'], [0.3, '#1d2a48'], [0.46, '#6b5a6e'], [0.5, '#e8b86d'], [0.52, '#3a3b4c'], [1, '#0b0f17']]),
    actualites: () => ciel([[0, '#4f74a8'], [0.35, '#9fbbd8'], [0.49, '#f3e6cf'], [0.51, '#7b8aa0'], [1, '#2b3546']]),
    test: () => ciel([[0, '#05070d'], [0.4, '#0f1a2e'], [0.5, '#2a3d5e'], [0.53, '#0c121d'], [1, '#05070d']]),
  }

  // ---------------------------------------------------------------------------
  // La scène
  // ---------------------------------------------------------------------------

  const scene = document.querySelector('a-scene')
  const racine = document.getElementById('salles')
  const salles = {}
  let salleCourante = null

  function nouvelleSalle(id) {
    const el = document.createElement('a-entity')
    el.id = 'salle-' + id
    el.setAttribute('visible', 'false')
    racine.appendChild(el)
    salles[id] = el
    return el
  }

  // Ciel commun, dont on change la texture.
  const sphereCiel = new THREE.Mesh(
    new THREE.SphereGeometry(500, 48, 24),
    new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false }),
  )
  const texturesCiel = {}
  function poserCiel(id) {
    texturesCiel[id] = texturesCiel[id] || CIELS[id]()
    sphereCiel.material.map = texturesCiel[id]
    sphereCiel.material.needsUpdate = true
  }

  // La tour : plateforme circulaire et garde-corps. L'horizon est peint dans le ciel.
  // Le sol est découpé en petits triangles : un grand triangle qui passe sous la
  // caméra est mal découpé par certains rendus logiciels et masque ce qui est posé dessus.
  function construireTour(parent) {
    const t = document.createElement('a-entity')
    t.innerHTML = `
      <a-ring radius-inner="0.01" radius-outer="6" segments-theta="96" segments-phi="24" rotation="-90 0 0"
        material="color: ${C.ardoise}; roughness: 0.9"></a-ring>
      <a-torus radius="6" radius-tubular="0.03" rotation="90 0 0" position="0 0.01 0" segments-radial="8" segments-tubular="128"
        material="color: ${C.or}; emissive: ${C.or}; emissiveIntensity: 0.6"></a-torus>
      <a-torus radius="6.05" radius-tubular="0.025" rotation="90 0 0" position="0 1.05 0" segments-tubular="128"
        material="color: #8a93a3; metalness: 0.6; roughness: 0.4"></a-torus>
      <a-ring radius-inner="0.55" radius-outer="0.6" rotation="-90 0 0" position="0 0.02 0"
        material="color: ${C.or}; shader: flat"></a-ring>
    `
    for (let i = 0; i < 16; i++) {
      const { position } = surCercle(i * 22.5, 6.05, 0.52)
      const p = document.createElement('a-cylinder')
      p.setAttribute('radius', '0.025')
      p.setAttribute('height', '1.05')
      p.setAttribute('color', '#8a93a3')
      p.setAttribute('position', position)
      t.appendChild(p)
    }
    parent.appendChild(t)
  }

  // ---- Le Hub -----------------------------------------------------------------

  const PORTAILS = [
    { id: 'silence', nom: 'Silence', signe: '◯' },
    { id: 'sante', nom: 'Santé', signe: '♡' },
    { id: 'domaines', nom: 'Les 7 domaines', signe: '✦' },
    { id: 'actualites', nom: 'Actualités', sous: 'Voir le monde', signe: '☼', actif: true, teinte: '#fbe9c6' },
    { id: 'test', nom: 'Salle test', sous: 'Respirer', signe: '∞', actif: true, teinte: '#cfe0f5' },
    { id: 'cap', nom: 'Le Cap', signe: '➶' },
    { id: 'cieux', nom: 'Cieux Ouverts', signe: '✝' },
    { id: 'poum', nom: 'Poum Tchak', signe: '♪' },
  ]

  function construireHub() {
    const s = nouvelleSalle('hub')
    const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
    plaque(s, { w: 4.4, h: 1.0, dessin: 'titre', donnees: { date: date.charAt(0).toUpperCase() + date.slice(1) }, position: '0 3.25 -4.6' })

    // Les portails en arc devant soi, les deux actifs au centre.
    const ecart = 26
    PORTAILS.forEach((p, i) => {
      const angle = (i - (PORTAILS.length - 1) / 2) * ecart
      const { position, rotation } = surCercle(angle, 4.4, 0)
      const g = document.createElement('a-entity')
      g.setAttribute('position', position)
      g.setAttribute('rotation', rotation)
      g.innerHTML = `<a-torus radius="0.62" radius-tubular="0.035" position="0 1.75 0" segments-tubular="96"
        material="color: ${p.actif ? C.or : C.eteint}; emissive: ${p.actif ? C.or : '#000'}; emissiveIntensity: ${p.actif ? 0.8 : 0}"></a-torus>`
      if (p.actif) {
        g.firstElementChild.setAttribute('animation', `property: rotation; to: 0 0 360; loop: true; dur: ${24000 + i * 3000}; easing: linear`)
      }
      const entrer = p.actif ? () => allerA(p.id) : null
      plaque(g, { w: 1.2, h: 1.2, dessin: 'portail', donnees: p, position: '0 1.75 -0.01', clic: entrer, forme: 'disque' })
      plaque(g, { w: 1.3, h: 0.36, dessin: 'etiquette', donnees: p, position: '0 0.82 0.02', clic: entrer })
      s.appendChild(g)
    })
    return s
  }

  // ---- Actualités ----------------------------------------------------------------

  const lues = new Set()
  let cartes = [] // [{ el, nouvelle }]
  let lecture, boutonOuvrir, boutonFermer, boutonRetour, nouvelleOuverte = null

  function construireActualites() {
    const s = nouvelleSalle('actualites')
    const bandeau = plaque(s, { w: 3.0, h: 0.5, dessin: 'bandeau', donnees: { titre: 'Les nouvelles', sous: 'Chargement…' }, position: '0 2.95 -3.4' })

    const colonnes = [
      { id: 'france', nom: 'France', angle: -40 },
      { id: 'monde', nom: 'Monde', angle: 0 },
      { id: 'comprendre', nom: 'Comprendre', angle: 40 },
    ]
    const parColonne = {}
    colonnes.forEach((col) => {
      const { position, rotation } = surCercle(col.angle, 3.3, 0)
      const g = document.createElement('a-entity')
      g.setAttribute('position', position)
      g.setAttribute('rotation', rotation)
      s.appendChild(g)
      plaque(g, { w: 1.5, h: 0.22, dessin: 'entete', donnees: { texte: col.nom }, position: '0 2.45 0' })
      parColonne[col.id] = [0, 1, 2].map((k) => {
        const el = plaque(g, {
          w: 1.5, h: 0.5, dessin: 'carte', donnees: { vide: 'Chargement…' }, position: `0 ${2.03 - k * 0.56} 0`,
          clic: () => { const c = cartes.find((x) => x.el === el); if (c && c.nouvelle) ouvrir(c) },
        })
        cartes.push({ el, nouvelle: null })
        return el
      })
    })

    // Le panneau de lecture, devant soi, caché tant qu'on n'a rien choisi.
    lecture = plaque(s, { w: 2.0, h: 1.3, dessin: 'lecture', position: '0 1.7 -2.0' })
    boutonOuvrir = plaque(s, { w: 0.8, h: 0.2, dessin: 'bouton', donnees: { texte: 'Ouvrir l’article', plein: true }, position: '-0.45 0.9 -1.98', clic: ouvrirArticle })
    boutonFermer = plaque(s, { w: 0.8, h: 0.2, dessin: 'bouton', donnees: { texte: 'Fermer' }, position: '0.45 0.9 -1.98', clic: fermer })
    boutonRetour = plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.55 -2.6', rotation: '-35 0 0', clic: () => allerA('hub') })
    montrerLecture(false)

    chargerNouvelles(bandeau, parColonne)
    return s
  }

  function montrerLecture(oui) {
    for (const el of [lecture, boutonOuvrir, boutonFermer]) {
      el.setAttribute('visible', oui)
      if (el !== lecture) el.dataset.clic = oui ? '1' : ''
    }
    // Une chose à la fois : on referme l'article avant de quitter la salle.
    boutonRetour.setAttribute('visible', !oui)
    boutonRetour.dataset.clic = oui ? '' : '1'
    rafraichirCliquables()
  }

  function ouvrir(carte) {
    nouvelleOuverte = carte.nouvelle
    lues.add(carte.nouvelle.lien)
    maj(carte.el, { lue: true })
    maj(lecture, carte.nouvelle)
    montrerLecture(true)
  }

  function fermer() {
    nouvelleOuverte = null
    montrerLecture(false)
  }

  function ouvrirArticle() {
    if (!nouvelleOuverte) return
    const lien = nouvelleOuverte.lien
    if (!/^https?:\/\//.test(lien)) return
    // Dans le casque, on sort de la VR pour lire l'article dans un onglet.
    if (scene.is('vr-mode')) scene.exitVR()
    window.open(lien, '_blank', 'noopener')
  }

  async function chargerNouvelles(bandeau, parColonne) {
    try {
      const res = await fetch('/api/actualites', { headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const donnees = await res.json()
      let total = 0
      for (const r of donnees.rubriques || []) {
        const els = parColonne[r.id]
        if (!els) continue
        els.forEach((el, k) => {
          const n = r.nouvelles[k]
          const carte = cartes.find((c) => c.el === el)
          carte.nouvelle = n || null
          if (n) total++
          maj(el, n ? Object.assign({ vide: null, lue: lues.has(n.lien) }, n) : { vide: 'Rien de plus ici pour l’instant.' })
        })
      }
      const heure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(donnees.misAJour))
      maj(bandeau, {
        sous: total
          ? `${total} titres, mis à jour à ${heure}. C’est assez pour aujourd’hui.`
          : 'Les sources ne répondent pas pour l’instant. Reviens un peu plus tard.',
      })
    } catch (e) {
      console.warn('[hub] nouvelles indisponibles', e)
      maj(bandeau, { sous: 'Les nouvelles ne sont pas disponibles pour l’instant.' })
      cartes.forEach((c) => maj(c.el, { vide: 'Indisponible.' }))
    }
  }

  // ---- Salle test ------------------------------------------------------------------

  function construireTest() {
    const s = nouvelleSalle('test')
    s.innerHTML = `
      <a-sphere radius="0.45" position="0 1.6 -3" segments-width="48" segments-height="24"
        material="color: #cfe0f5; emissive: #8fb3e0; emissiveIntensity: 0.5; roughness: 0.3"
        animation="property: scale; from: 1 1 1; to: 1.35 1.35 1.35; dir: alternate; loop: true; dur: 5000; easing: easeInOutSine"></a-sphere>
    `
    plaque(s, {
      w: 2.4, h: 0.7, dessin: 'texte', position: '0 2.65 -3.2',
      donnees: { titre: 'Salle test', texte: 'Inspire quand la sphère grandit, expire quand elle diminue. Ici viendra une vraie salle.' },
    })
    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.55 -2.6', rotation: '-35 0 0', clic: () => allerA('hub') })

    // Quelques étoiles, immobiles.
    const n = 600
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 * Math.PI
      const v = Math.acos(Math.random() * 0.9) // hémisphère haut seulement
      pos[i * 3] = 300 * Math.sin(v) * Math.cos(u)
      pos[i * 3 + 1] = 300 * Math.cos(v)
      pos[i * 3 + 2] = 300 * Math.sin(v) * Math.sin(u)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    s.object3D.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.4, sizeAttenuation: true })))
    return s
  }

  // ---------------------------------------------------------------------------
  // Navigation entre les salles
  // ---------------------------------------------------------------------------

  // Seuls les objets de la salle visible répondent au rayon.
  function rafraichirCliquables() {
    for (const [id, s] of Object.entries(salles)) {
      s.querySelectorAll('[data-clic]').forEach((el) => {
        el.classList.toggle('cliquable', id === salleCourante && el.dataset.clic === '1')
      })
    }
  }

  const voile = document.getElementById('voile')
  function fondu(de, a, ms) {
    return new Promise((fin) => {
      voile.setAttribute('visible', true)
      const t0 = performance.now()
      const pas = (t) => {
        const k = Math.min((t - t0) / ms, 1)
        voile.setAttribute('material', 'opacity', de + (a - de) * k)
        if (k < 1) requestAnimationFrame(pas)
        else { if (a === 0) voile.setAttribute('visible', false); fin() }
      }
      requestAnimationFrame(pas)
    })
  }

  async function allerA(id, sansFondu) {
    if (!salles[id] || id === salleCourante) return
    if (!sansFondu) await fondu(0, 1, 280)
    if (salleCourante) salles[salleCourante].setAttribute('visible', false)
    salles[id].setAttribute('visible', true)
    salleCourante = id
    poserCiel(id)
    if (id !== 'actualites' && lecture) fermer()
    rafraichirCliquables()
    history.replaceState(null, '', id === 'hub' ? location.pathname : '#' + id)
    if (!sansFondu) await fondu(1, 0, 380)
  }

  function demarrer() {
    scene.object3D.add(sphereCiel)
    construireTour(scene)
    construireHub()
    construireActualites()
    construireTest()
    const depart = location.hash.slice(1)
    allerA(salles[depart] ? depart : 'hub', true)
    window.__hub = { allerA, salles: () => salleCourante } // pour les tests
  }

  if (scene.hasLoaded) demarrer()
  else scene.addEventListener('loaded', demarrer)
})()
