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

  // Couleurs, police, verre dépoli, ciels : tout vient de theme.js.
  const T = window.HUB_THEME
  const C = T.C
  const SANS = T.SANS
  const SERIF = T.SANS // une seule famille, Inter : le calme vient aussi de là
  const verre = T.verre
  const V = T.VOLUMES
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
      ppm: { type: 'number', default: 0 }, // pixels par mètre ; 0 : la valeur du Hub
    },
    init() {
      const ppm = this.data.ppm || PPM
      this.canvas = document.createElement('canvas')
      this.canvas.width = Math.round(this.data.w * ppm)
      this.canvas.height = Math.round(this.data.h * ppm)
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

  // ---------------------------------------------------------------------------
  // Attraper et déplacer un objet (le panneau du hall, le livre).
  //
  // - Au casque : gâchette latérale (grip) en visant l'objet ; il suit la main,
  //   et reste là où on le lâche.
  // - Sur ordinateur : clic maintenu sur l'objet et glisser.
  // La place est retenue dans ce navigateur, objet par objet.
  // ---------------------------------------------------------------------------

  const CLE_PLACES = 'horizon-ouvert.places.v1'
  let places = {}
  let placesLisibles = true
  try {
    const brut = localStorage.getItem(CLE_PLACES)
    if (brut) places = JSON.parse(brut)
    if (!places || typeof places !== 'object') throw new Error('format')
  } catch (e) {
    placesLisibles = false
    places = {}
    console.warn('[hub] places des objets illisibles, elles ne seront pas modifiées', e)
  }
  let finGlisse = 0 // un glisser qui se termine ne doit pas compter comme un clic
  let tenu = null // { el, main } ou { el, souris: true, distance }

  AFRAME.registerComponent('attrapable', {
    schema: { id: { type: 'string' }, retenir: { type: 'boolean', default: true } },
    init() {
      const o = this.el.object3D
      o.rotation.order = 'YXZ' // le cap d'abord, puis l'inclinaison : l'objet reste lisible
      this.origine = { p: o.position.clone(), r: o.rotation.clone() }
      const sauve = this.data.retenir && places[this.data.id]
      if (sauve && Array.isArray(sauve.p) && Array.isArray(sauve.r)) {
        o.position.fromArray(sauve.p)
        o.rotation.set(sauve.r[0], sauve.r[1], sauve.r[2], 'YXZ')
      }
    },
    // Revenir à la place de départ (le livre, à chaque nouvel article).
    remettre() {
      const o = this.el.object3D
      if (tenu && tenu.el === this.el) lacher()
      o.position.copy(this.origine.p)
      o.rotation.copy(this.origine.r)
    },
    tick() {
      if (!tenu || tenu.el !== this.el || !tenu.souris) return
      const r = document.getElementById('camera').components.raycaster
      if (!r || !r.raycaster) return
      const ray = r.raycaster.ray
      const o = this.el.object3D
      const monde = ray.origin.clone().addScaledVector(ray.direction, tenu.distance)
      o.parent.worldToLocal(monde)
      o.position.copy(monde)
      // Toujours tourné vers la personne, avec son inclinaison d'origine.
      const cam = new THREE.Vector3()
      document.getElementById('camera').object3D.getWorldPosition(cam)
      o.parent.worldToLocal(cam)
      o.rotation.y = Math.atan2(cam.x - o.position.x, cam.z - o.position.z)
    },
  })

  function retenirPlace(el) {
    const c = el.components.attrapable
    if (!c || !c.data.retenir || !placesLisibles) return
    const o = el.object3D
    places[c.data.id] = { p: o.position.toArray().map((v) => Math.round(v * 1000) / 1000), r: [o.rotation.x, o.rotation.y, o.rotation.z] }
    try { localStorage.setItem(CLE_PLACES, JSON.stringify(places)) } catch (e) { /* stockage indisponible */ }
  }

  // Garde l'objet à portée : ni sous le sol, ni hors d'atteinte.
  function borner(o) {
    o.position.y = Math.min(2.6, Math.max(0.2, o.position.y))
    const h = Math.hypot(o.position.x, o.position.z)
    if (h > 4) { o.position.x *= 4 / h; o.position.z *= 4 / h }
    if (h < 0.3 && h > 0) { o.position.x *= 0.3 / h; o.position.z *= 0.3 / h }
  }

  function attraperDans(main, el) {
    tenu = { el, main }
    main.object3D.attach(el.object3D)
  }

  function lacher() {
    if (!tenu) return
    const { el, main } = tenu
    tenu = null
    finGlisse = performance.now()
    if (main) {
      // On le repose dans sa salle, là où la main l'a laissé.
      el.parentEl.object3D.attach(el.object3D)
      const o = el.object3D
      const yaw = new THREE.Euler().setFromQuaternion(o.quaternion, 'YXZ')
      o.rotation.set(yaw.x, yaw.y, 0, 'YXZ')
    }
    borner(el.object3D)
    retenirPlace(el)
    const cam = document.getElementById('camera')
    cam.setAttribute('look-controls', 'enabled', true)
  }

  // Sur ordinateur : appui sur un objet attrapable, puis glisser de quelques pixels.
  let appui = null // { el, x, y }
  document.addEventListener('mousedown', (ev) => {
    const cam = document.getElementById('camera')
    if (!ev.detail || ev.detail.cursorEl !== cam || !ev.target.closest) return
    const el = ev.target.closest('[attrapable]')
    if (!el) return
    appui = { el }
    // La vue ne tourne pas pendant qu'on tient un objet.
    cam.setAttribute('look-controls', 'enabled', false)
  })
  let souris = null
  window.addEventListener('pointerdown', (ev) => { souris = { x: ev.clientX, y: ev.clientY } })
  window.addEventListener('pointermove', (ev) => {
    if (!appui || tenu || !souris) return
    if (Math.hypot(ev.clientX - souris.x, ev.clientY - souris.y) < 6) return
    const cam = new THREE.Vector3()
    document.getElementById('camera').object3D.getWorldPosition(cam)
    const ici = new THREE.Vector3()
    appui.el.object3D.getWorldPosition(ici)
    tenu = { el: appui.el, souris: true, distance: Math.max(0.5, cam.distanceTo(ici)) }
  })
  window.addEventListener('pointerup', () => {
    const cam = document.getElementById('camera')
    if (tenu && tenu.souris) lacher()
    else if (appui) cam.setAttribute('look-controls', 'enabled', true)
    appui = null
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

  // Découpe un texte en lignes qui tiennent dans la largeur, entre deux mots.
  function couper(ctx, texte, largeur) {
    const mots = String(texte || '').split(/\s+/).filter(Boolean)
    const lignes = []
    let ligne = ''
    for (const mot of mots) {
      const essai = ligne ? ligne + ' ' + mot : mot
      if (ctx.measureText(essai).width > largeur && ligne) { lignes.push(ligne); ligne = mot } else ligne = essai
    }
    if (ligne) lignes.push(ligne)
    return lignes
  }

  function plaque(parent, { w, h, dessin, donnees, position, rotation, clic, forme, ppm }) {
    const el = document.createElement('a-entity')
    el.donnees = donnees || {}
    el.setAttribute('toile', { w, h, dessin, forme: forme || 'plan', ppm: ppm || 0 })
    if (position) el.setAttribute('position', position)
    if (rotation) el.setAttribute('rotation', rotation)
    if (clic) {
      el.dataset.clic = '1'
      el.setAttribute('survol', '')
      let dernier = 0
      el.addEventListener('click', (ev) => {
        // Un même appui peut arriver deux fois (curseur + gâchette) : on n'en prend qu'un.
        const t = performance.now()
        if (t - finGlisse < 300) return // c'était un glisser, pas un clic
        if (t - dernier < 450) return
        dernier = t
        clic(ev)
      })
    }
    parent.appendChild(el)
    return el
  }

  function maj(el, donnees) {
    el.donnees = Object.assign(el.donnees || {}, donnees)
    // Un objet fait de plusieurs toiles (le livre) se redessine lui-même.
    if (el.surMaj) el.surMaj(el.donnees)
    // Pas encore initialisée : init() dessinera avec les données à jour.
    const t = el.components && el.components.toile
    if (t && t.canvas) t.redessiner()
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
    ctx.font = `300 ${H * 0.36}px ${SERIF}`
    ctx.fillText('Le Hub', W / 2, H * 0.4)
    ctx.fillStyle = C.or
    ctx.font = `${H * 0.13}px ${SANS}`
    ctx.fillText('Voir clairement. Discerner sereinement. Garder le cap.', W / 2, H * 0.64)
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.11}px ${SANS}`
    ctx.fillText(d.date || '', W / 2, H * 0.86)
  }

  // Le disque cliquable déborde un peu de l'anneau (rayon 0,47 m) : on clique sur
  // tout le cercle qu'on voit, anneau compris. Le verre, lui, s'arrête à l'anneau.
  const DISQUE_PORTAIL = 1.08 // diamètre de la zone cliquable, en mètres
  const VERRE_PORTAIL = 0.92 / DISQUE_PORTAIL // part du diamètre que remplit le verre

  DESSINS.portail = (ctx, W, H, d) => {
    // Un disque de verre, éclairé de l'intérieur par la teinte de la salle.
    const teinte = d.actif ? d.teinte || C.cyan : C.eteint
    const R = (W / 2) * VERRE_PORTAIL
    const g = ctx.createRadialGradient(W / 2, H / 2, W * 0.04, W / 2, H / 2, R)
    g.addColorStop(0, T.alpha(teinte, 0.42))
    g.addColorStop(0.6, 'rgba(18,26,50,0.72)')
    g.addColorStop(1, 'rgba(11,16,32,0.9)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(W / 2, H / 2, R, 0, Math.PI * 2)
    ctx.fill()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = d.actif ? C.texte : C.doux
    ctx.shadowColor = T.alpha(teinte, 0.9)
    ctx.shadowBlur = W * 0.06
    ctx.font = `300 ${W * 0.3 * VERRE_PORTAIL}px ${SANS}`
    ctx.fillText(d.signe || '', W / 2, H / 2)
    ctx.shadowBlur = 0
  }

  DESSINS.etiquette = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, H * 0.3, { accent: d.actif ? d.teinte || C.cyan : null })
    ctx.textAlign = 'center'
    ctx.fillStyle = d.actif ? C.texte : C.doux
    ecrireAjuste(ctx, d.nom, W / 2, H * 0.46, W * 0.88, 600, H * 0.36)
    ctx.fillStyle = d.actif ? C.doux : C.eteint
    ecrireAjuste(ctx, d.actif ? d.sous : 'Bientôt', W / 2, H * 0.8, W * 0.88, 400, H * 0.24)
  }

  // Écrit une ligne en réduisant la police jusqu'à ce qu'elle tienne : jamais de
  // texte qui déborde sur l'étiquette voisine.
  function ecrireAjuste(ctx, texte, x, y, largeur, graisse, taille) {
    let t = taille
    ctx.font = `${graisse} ${t}px ${SANS}`
    while (t > taille * 0.6 && ctx.measureText(texte).width > largeur) {
      t *= 0.94
      ctx.font = `${graisse} ${t}px ${SANS}`
    }
    ctx.fillText(texte, x, y)
  }

  // L'intitulé d'une famille de portails, au-dessus d'eux.
  DESSINS.famille = (ctx, W, H, d) => {
    ctx.textAlign = 'center'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.42}px ${SANS}`
    T.capitales(ctx, d.texte, W / 2, H * 0.55)
    const l = ctx.createLinearGradient(0, 0, W, 0)
    l.addColorStop(0, T.alpha(C.or, 0))
    l.addColorStop(0.5, T.alpha(C.or, 0.55))
    l.addColorStop(1, T.alpha(C.or, 0))
    ctx.fillStyle = l
    ctx.fillRect(W * 0.1, H * 0.82, W * 0.8, 2)
  }

  DESSINS.bouton = (ctx, W, H, d) => {
    if (d.plein) rect(ctx, 4, 4, W - 8, H - 8, H * 0.45, C.cyan, null)
    else verre(ctx, 4, 4, W - 8, H - 8, H * 0.45, { accent: C.cyan })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = d.plein ? C.nuit : C.texte
    ctx.font = `500 ${H * 0.4}px ${SANS}`
    ctx.fillText(d.texte, W / 2, H / 2 + 2)
  }

  DESSINS.entete = (ctx, W, H, d) => {
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.44}px ${SANS}`
    T.capitales(ctx, d.texte, 12, H * 0.62)
    const l = ctx.createLinearGradient(12, 0, W - 12, 0)
    l.addColorStop(0, T.alpha(C.or, 0.7))
    l.addColorStop(1, T.alpha(C.or, 0))
    ctx.fillStyle = l
    ctx.fillRect(12, H * 0.86, W - 24, 2)
  }

  // La une : bandeau du journal + le titre principal du moment.
  DESSINS.une = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 28, { accent: d.titre ? C.cyan : null })
    const m = 40
    ctx.textAlign = 'center'
    ctx.fillStyle = C.texte
    ctx.font = `300 ${H * 0.16}px ${SERIF}`
    ctx.fillText('Le Journal d’Horizon', W / 2, H * 0.2)
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.065}px ${SANS}`
    ctx.fillText(d.edition || '', W / 2, H * 0.3)
    ctx.fillStyle = 'rgba(234,240,250,0.16)'
    ctx.fillRect(m, H * 0.345, W - 2 * m, 2)
    if (d.titre) {
      ctx.textAlign = 'left'
      ctx.fillStyle = C.or
      ctx.font = `600 ${H * 0.06}px ${SANS}`
      ctx.fillText(['À LA UNE', d.source, ilYa(d.publie), d.video ? '▶ VIDÉO' : ''].filter(Boolean).join('  ·  '), m, H * 0.46)
      ctx.fillStyle = C.texte
      ctx.font = `600 ${H * 0.11}px ${SERIF}`
      const y = paragraphe(ctx, d.titre, m, H * 0.6, W - 2 * m, H * 0.13, 2)
      ctx.fillStyle = C.clair
      ctx.font = `${H * 0.065}px ${SERIF}`
      paragraphe(ctx, d.resume, m, y + H * 0.01, W - 2 * m, H * 0.08, 2)
    } else {
      ctx.fillStyle = C.doux
      ctx.font = `${H * 0.08}px ${SERIF}`
      paragraphe(ctx, d.sous || '', W / 2, H * 0.6, W - 2 * m, H * 0.1, 3)
    }
  }

  DESSINS.carte = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 22, d.vide ? { leger: true } : { accent: d.lue ? null : C.cyan })
    const m = 26
    ctx.textAlign = 'left'
    if (d.vide) {
      ctx.fillStyle = C.doux
      ctx.font = `${H * 0.12}px ${SERIF}`
      paragraphe(ctx, d.vide, m, H * 0.45, W - 2 * m, H * 0.17, 2)
      return
    }
    ctx.fillStyle = d.lue ? C.doux : C.texte
    ctx.font = `600 ${H * 0.125}px ${SERIF}`
    paragraphe(ctx, d.titre, m, H * 0.27, W - 2 * m, H * 0.165, 3)
    ctx.fillStyle = C.or
    ctx.font = `500 ${H * 0.09}px ${SANS}`
    ctx.fillText([d.video ? '▶ vidéo' : '', d.texte ? 'à lire ici' : '', d.source, ilYa(d.publie)].filter(Boolean).join(' · '), m, H * 0.88)
  }

  DESSINS.lecture = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 28, { dense: true })
    const m = 54
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.042}px ${SANS}`
    ctx.fillText([d.source, ilYa(d.publie), d.complet ? 'article entier' : '', d.pages > 1 ? `page ${d.page + 1} sur ${d.pages}` : ''].filter(Boolean).join(' · '), m, H * 0.1)
    ctx.fillStyle = C.texte
    let y = H * 0.2
    if (d.page === 0) {
      ctx.font = `600 ${H * 0.064}px ${SERIF}`
      y = paragraphe(ctx, d.titre, m, y, W - 2 * m, H * 0.08, 3) + H * 0.03
    }
    ctx.fillStyle = C.clair
    ctx.font = `${H * 0.048}px ${SERIF}`
    paragraphe(ctx, (d.morceaux && d.morceaux[d.page]) || 'Pas de texte dans le flux : ouvre l’article pour le lire.', m, y, W - 2 * m, H * 0.066, 20)
  }

  DESSINS.texte = (ctx, W, H, d) => {
    ctx.textAlign = 'center'
    ctx.fillStyle = C.texte
    ctx.font = `300 ${H * 0.2}px ${SERIF}`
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

  const CIELS = Object.fromEntries(Object.entries(T.CIELS).map(([id, arrets]) => [id, () => ciel(arrets)]))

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
    texturesCiel[id] = texturesCiel[id] || (CIELS[id] || CIELS.hub)()
    sphereCiel.material.map = texturesCiel[id]
    sphereCiel.material.needsUpdate = true
  }

  // La tour : plateforme circulaire et garde-corps. L'horizon est peint dans le ciel.
  // Le sol est découpé en petits triangles : un grand triangle qui passe sous la
  // caméra est mal découpé par certains rendus logiciels et masque ce qui est posé dessus.
  let tourEl = null
  function construireTour(parent) {
    const t = document.createElement('a-entity')
    t.innerHTML = `
      <a-ring radius-inner="0.01" radius-outer="6" segments-theta="96" segments-phi="24" rotation="-90 0 0"
        material="color: ${V.sol}; roughness: 0.95"></a-ring>
      <a-torus radius="6" radius-tubular="0.015" rotation="90 0 0" position="0 0.01 0" segments-radial="8" segments-tubular="128"
        material="color: ${C.cyan}; emissive: ${C.cyan}; emissiveIntensity: 0.25"></a-torus>
      <a-torus radius="6.05" radius-tubular="0.02" rotation="90 0 0" position="0 1.05 0" segments-tubular="128"
        material="color: ${V.rambarde}; metalness: 0.5; roughness: 0.35"></a-torus>
      <a-ring radius-inner="0.56" radius-outer="0.58" rotation="-90 0 0" position="0 0.02 0"
        material="color: ${C.or}; shader: flat; opacity: 0.7; transparent: true"></a-ring>
    `
    for (let i = 0; i < 16; i++) {
      const { position } = surCercle(i * 22.5, 6.05, 0.52)
      const p = document.createElement('a-cylinder')
      p.setAttribute('radius', '0.02')
      p.setAttribute('height', '1.05')
      p.setAttribute('color', V.rambarde)
      p.setAttribute('position', position)
      t.appendChild(p)
    }
    parent.appendChild(t)
    return t
  }

  // ---- Le Hub -----------------------------------------------------------------

  const PORTAILS = [
    { id: 'silence', nom: 'Silence', sous: 'Une minute sans rien faire', signe: '◯', actif: true, teinte: C.or },
    { id: 'domaines', nom: 'Les 7 domaines', sous: 'Se poser une question', signe: '✦', actif: true, teinte: C.or },
    { id: 'sante', nom: 'Santé', sous: 'Dix secondes', signe: '♡', actif: true, teinte: C.or },
    { id: 'observatoire', nom: 'Observatoire', sous: 'Le monde en direct', signe: '◎', actif: true, teinte: C.cyan },
    { id: 'actualites', nom: 'Actualités', sous: 'Voir le monde', signe: '☼', actif: true, teinte: C.cyan },
    { id: 'apprendre', nom: 'Apprendre', sous: 'Faire le point', signe: 'α', actif: true, teinte: C.cyan },
    { id: 'reperage', nom: 'Repérage', sous: 'Où sont mes lacunes', signe: '⌖', actif: true, teinte: C.or },
    { id: 'classe', nom: 'Une classe', sous: 'Leçon du jour', signe: '✎', actif: true, teinte: C.cyan },
    { id: 'gare', nom: 'Une gare', sous: 'Le tableau des départs', signe: '⇢', actif: true, teinte: C.cyan },
    { id: 'exercer', nom: 'S’exercer', sous: 'Calcul, maths, géométrie', signe: '÷', actif: true, teinte: C.cyan },
    { id: 'entrainement', nom: 'Entraînement', sous: 'Répéter une situation', signe: '◈', actif: true, teinte: C.or },
    { id: 'patrimoine', nom: 'Patrimoine', sous: 'Voir ce que tu possèdes', signe: '◇', actif: true, teinte: C.cyan },
    { id: 'dessin', nom: 'Atelier BD', sous: 'Cases, bulles, planche', signe: '✐', actif: true, teinte: C.cyan },
    { id: 'frise', nom: 'La frise', sous: 'L’histoire dans l’ordre', signe: '⧗', actif: true, teinte: C.or },
    { id: 'langues', nom: 'Langues', sous: 'Phrases en anglais', signe: 'Aa', actif: true, teinte: C.cyan },
    { id: 'cap', nom: 'Le Cap', sous: 'Garder le cap', signe: '➶', actif: true, teinte: C.or },
    { id: 'carriere', nom: 'Carrière', sous: 'Réfléchir à son travail', signe: '◐', actif: true, teinte: C.or },
    { id: 'cieux', nom: 'Cieux Ouverts', sous: 'La vie spirituelle', signe: '✝', actif: true, teinte: C.or, lien: 'https://www.cieuxouverts.bzh/vr' },
    { id: 'poum', nom: 'Poum Tchak', sous: 'La musique', signe: '♪', actif: true, teinte: C.cyan, lien: 'https://vbelleton.github.io/poum-tchak/' },
    { id: 'site', nom: 'Mon site', sous: 'vbelleton.github.io', signe: '⌂', actif: true, teinte: C.cyan, lien: 'https://vbelleton.github.io' },
  ]

  let titreHub = null
  let finAnnonce = 0
  function annoncer(texte) {
    if (!titreHub) return
    const date = titreHub.donnees.dateReelle
    maj(titreHub, { date: texte })
    clearTimeout(finAnnonce)
    finAnnonce = setTimeout(() => maj(titreHub, { date }), 3500)
  }

  // Les familles de portails. Cieux Ouverts et Poum Tchak sont d'autres sites,
  // mais ils se rangent comme les autres salles : rien ne les distingue, on y
  // passe comme on entre dans une salle. Un portail rangé nulle part va dans
  // « Discerner » : une salle ajoutée sans être rangée apparaît quand même.
  const FAMILLES = [
    { nom: 'S’informer', ids: ['actualites', 'observatoire', 'gare'] },
    { nom: 'Apprendre', ids: ['reperage', 'apprendre', 'classe', 'frise', 'langues', 'udemy'] },
    { nom: 'Pratiquer', ids: ['exercer', 'entrainement', 'dessin', 'poum'] },
    { nom: 'Discerner', ids: ['silence', 'sante', 'domaines', 'carriere', 'cieux', 'site', 'patrimoine', 'cap'] },
  ]

  function rangerPortails() {
    const parId = new Map(PORTAILS.map((p) => [p.id, p]))
    const familles = FAMILLES.map((f) => ({ nom: f.nom, portails: f.ids.filter((id) => parId.has(id)).map((id) => parId.get(id)) }))
    const ranges = new Set(FAMILLES.flatMap((f) => f.ids))
    for (const p of PORTAILS) {
      if (ranges.has(p.id)) continue
      familles.find((f) => f.nom === 'Discerner').portails.push(p)
    }
    return familles.filter((f) => f.portails.length)
  }

  function construirePortail(s, p, angle, rayon, rang) {
    const { position, rotation } = surCercle(angle, rayon, 0)
    const g = document.createElement('a-entity')
    g.setAttribute('position', position)
    g.setAttribute('rotation', rotation)
    g.dataset.portail = p.id
    g.innerHTML = `<a-torus radius="0.47" radius-tubular="0.009" position="0 1.72 0" segments-tubular="72"
      material="color: ${p.actif ? p.teinte : C.eteint}; emissive: ${p.actif ? p.teinte : '#000'}; emissiveIntensity: ${p.actif ? 0.3 : 0}"></a-torus>`
    if (p.actif) {
      g.firstElementChild.setAttribute('animation', `property: rotation; to: 0 0 360; loop: true; dur: ${24000 + rang * 3000}; easing: linear`)
    }
    const entrer = p.lien ? () => ouvrirLien(p.lien) : p.actif ? () => allerA(p.id) : () => annoncer(`${p.nom} : cette salle n’est pas encore ouverte.`)
    plaque(g, { w: DISQUE_PORTAIL, h: DISQUE_PORTAIL, dessin: 'portail', donnees: p, position: '0 1.72 -0.01', clic: entrer, forme: 'disque' })
    plaque(g, { w: 0.98, h: 0.3, dessin: 'etiquette', donnees: p, position: '0 0.98 0.02', clic: entrer })
    s.appendChild(g)
  }

  function construireHub() {
    const s = nouvelleSalle('hub')
    const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
    const dateTxt = date.charAt(0).toUpperCase() + date.slice(1)
    titreHub = plaque(s, { w: 4.4, h: 1.0, dessin: 'titre', donnees: { date: dateTxt, dateReelle: dateTxt }, position: '0 3.25 -4.6' })

    // Les portails, rangés par famille dans l'ordre de la méthode : s'informer,
    // apprendre, pratiquer, discerner. Un intitulé doré
    // au-dessus de chaque famille, un vide entre deux familles : on voit d'un
    // coup d'œil où aller selon ce qu'on vient chercher.
    const familles = rangerPortails()
    const total = familles.reduce((n, f) => n + f.portails.length, 0)
    const PAS = 11.5 // degrés entre deux portails voisins (≈ 0,92 m à 4,6 m)
    const VIDE = 7 // degrés en plus entre deux familles
    const RAYON = 4.6
    const largeurArc = (total - 1) * PAS + (familles.length - 1) * VIDE
    let angle = -largeurArc / 2
    let rang = 0
    familles.forEach((f) => {
      const debut = angle
      f.portails.forEach((p, i) => {
        if (i > 0) angle += PAS
        construirePortail(s, p, angle, RAYON, rang++)
      })
      const milieu = (debut + angle) / 2
      const largeur = Math.max(1.3, (f.portails.length - 1) * 0.92 + 0.8)
      const { position, rotation } = surCercle(milieu, RAYON + 0.05, 2.42)
      const intitule = plaque(s, { w: largeur, h: 0.28, dessin: 'famille', donnees: { texte: f.nom } })
      intitule.setAttribute('position', position)
      intitule.setAttribute('rotation', rotation)
      angle += PAS + VIDE
    })
    construireHall(s)
    // Le son d'ambiance (ambiance.js) : un seul interrupteur, à droite du pupitre du hall.
    if (window.Ambiance) {
      const libelle = () => (window.Ambiance.actif() ? '♪  Son : doux' : '♪  Son : coupé')
      const bouton = plaque(s, { w: 0.8, h: 0.22, dessin: 'bouton', donnees: { texte: libelle() }, position: '1.85 0.62 -1.35', rotation: '-35 -45 0', clic: () => window.Ambiance.basculer() })
      window.Ambiance.surChangement(() => maj(bouton, { texte: libelle() }))
    }
    return s
  }

  // Le hall : « Que mérite mon attention aujourd'hui ? » (voir hall.js). Le Hub lui
  // passe ses outils de dessin et un instantané de ce qu'il sait, rien de plus.
  function construireHall(s) {
    if (!window.HALL) return
    window.HALL.construire(s, {
      plaque, maj, DESSINS, C, SANS, SERIF, T, paragraphe, allerA,
      etat() {
        const auj = new Date()
        const q = savoirDuJour()
        return {
          savoir: q ? { domaine: NOMS[q.d] || '' } : null,
          apprendre: banque.domaines.length ? carteDomaines() : [],
          exercer: EX ? EX.COMPETENCES.map((c) => ({ nom: c.nom, etat: memEx.c[c.id] || null })) : [],
          paliers: EX ? EX.PALIERS : 5,
          domaines: DOMAINES,
          notes: lireDomaines().notes,
          jour: Math.floor(Date.UTC(auj.getFullYear(), auj.getMonth(), auj.getDate()) / 86400000),
        }
      },
      async titresNeufs() {
        try {
          const res = await fetch('/api/actualites', { headers: { accept: 'application/json' } })
          if (!res.ok) throw new Error('HTTP ' + res.status)
          const donnees = await res.json()
          return (donnees.rubriques || []).flatMap((r) => r.nouvelles).filter((n) => !vus[n.lien]).length
        } catch (e) {
          return null
        }
      },
    })
  }

  // ---- Actualités ----------------------------------------------------------------

  const lues = new Set()

  // Ne jamais remontrer un titre déjà vu : ce qui a été affiché quand on quitte
  // la salle est retenu 3 jours, et la visite suivante montre les suivants.
  const CLE_VUS = 'horizon-ouvert.actualites.v1'
  const GARDER_VUS = 3 * 24 * 3600 * 1000
  let vus = {}
  let vusLisibles = true
  try {
    const brut = localStorage.getItem(CLE_VUS)
    if (brut) {
      const lu = JSON.parse(brut)
      if (!lu || typeof lu.vus !== 'object') throw new Error('format')
      vus = lu.vus
    }
  } catch (e) {
    vusLisibles = false // ne jamais écraser ce qu'on n'a pas réussi à lire
    console.warn('[hub] titres déjà vus illisibles, ils ne seront pas modifiés', e)
  }
  function retenirVus(liens) {
    const maintenant = Date.now()
    for (const l of liens) vus[l] = maintenant
    for (const [l, t] of Object.entries(vus)) if (maintenant - t > GARDER_VUS) delete vus[l]
    if (!vusLisibles) return
    try { localStorage.setItem(CLE_VUS, JSON.stringify({ vus })) } catch (e) { /* stockage indisponible */ }
  }
  let cartes = [] // [{ el, nouvelle }]
  let une = null // { el, nouvelle }
  let lecture, boutonRetour, nouvelleOuverte = null
  let livre = null // le livre vivant (livre.js), s'il est chargé
  const boutonsLecture = {}

  // Découpe un texte en pages qui tiennent dans le panneau de lecture.
  function enPages(texte, taille) {
    const pages = []
    let reste = String(texte || '').trim()
    while (reste.length > taille) {
      let coupe = reste.lastIndexOf('. ', taille)
      if (coupe < taille * 0.5) coupe = reste.lastIndexOf(' ', taille)
      if (coupe <= 0) coupe = taille
      pages.push(reste.slice(0, coupe + 1).trim())
      reste = reste.slice(coupe + 1).trim()
    }
    if (reste) pages.push(reste)
    return pages
  }

  function construireActualites() {
    const s = nouvelleSalle('actualites')
    const elUne = plaque(s, {
      w: 3.4, h: 1.0, dessin: 'une', donnees: { sous: 'Chargement…' }, position: '0 3.2 -3.5', rotation: '8 0 0',
      clic: () => { if (une && une.nouvelle) ouvrir(une) },
    })
    une = { el: elUne, nouvelle: null }

    const colonnes = [
      { id: 'france', nom: 'France', angle: -54 },
      { id: 'monde', nom: 'Monde', angle: -18 },
      { id: 'comprendre', nom: 'Comprendre', angle: 18 },
      { id: 'regarder', nom: 'À regarder', angle: 54 },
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

    // Le livre, devant soi, caché tant qu'on n'a rien choisi. On tourne ses pages
    // en touchant la page de droite (avancer) ou de gauche (revenir).
    // Sans livre.js, l'ancien panneau de lecture.
    const pasUnGlisser = (f) => () => { if (performance.now() - finGlisse > 300) f() }
    livre = window.LIVRE
      ? window.LIVRE.creer(s, { C, SANS, SERIF, DESSINS }, { suivante: pasUnGlisser(pageSuivante), precedente: pasUnGlisser(pagePrecedente) })
      : null
    lecture = livre ? livre.el : plaque(s, { w: 2.2, h: 1.45, dessin: 'lecture', position: '0 1.75 -2.0' })
    const def = [
      ['video', '▶ Vidéo', true, () => ouvrirDehors(nouvelleOuverte && nouvelleOuverte.video, nouvelleOuverte && nouvelleOuverte.titre)],
      ['avant', '◂ Avant', false, pagePrecedente],
      ['suite', 'Suite ▸', true, pageSuivante],
      ['article', 'Sur le site ↗', false, () => ouvrirDehors(nouvelleOuverte && nouvelleOuverte.lien, nouvelleOuverte && nouvelleOuverte.titre)],
      ['fermer', 'Fermer', false, fermer],
    ]
    for (const [id, texte, plein, clic] of def) {
      boutonsLecture[id] = livre
        ? plaque(s, { w: 0.3, h: 0.1, dessin: 'bouton', donnees: { texte, plein }, position: '0 0.8 -0.8', rotation: '-40 0 0', clic })
        : plaque(s, { w: 0.5, h: 0.18, dessin: 'bouton', donnees: { texte, plein }, position: '0 0.9 -1.98', clic })
    }
    boutonRetour = plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.55 -2.6', rotation: '-35 0 0', clic: () => allerA('hub') })
    montrerLecture(false)

    s.addEventListener('entree-salle', () => chargerNouvelles(parColonne))
    s.addEventListener('sortie-salle', () => retenirVus([une, ...cartes].filter((c) => c.nouvelle).map((c) => c.nouvelle.lien)))
    return s
  }

  // Affiche les boutons utiles pour l'article ouvert, centrés sous le panneau.
  function montrerLecture(oui) {
    const n = nouvelleOuverte
    const utiles = {
      video: oui && !!(n && n.video),
      avant: oui && lecture.donnees.pages > 1 && lecture.donnees.page > 0,
      suite: oui && !!(lecture.donnees.pages > 1),
      article: oui,
      fermer: oui,
    }
    const ids = Object.keys(utiles).filter((id) => utiles[id])
    const pas = livre ? 0.32 : 0.53
    ids.forEach((id, i) => boutonsLecture[id].object3D.position.x = (i - (ids.length - 1) / 2) * pas)
    for (const [id, el] of Object.entries(boutonsLecture)) {
      el.setAttribute('visible', utiles[id])
      el.dataset.clic = utiles[id] ? '1' : ''
    }
    if (livre) livre.montrer(oui)
    else lecture.setAttribute('visible', oui)
    // Une chose à la fois : on referme l'article avant de quitter la salle.
    boutonRetour.setAttribute('visible', !oui)
    boutonRetour.dataset.clic = oui ? '' : '1'
    rafraichirCliquables()
  }

  function ouvrir(carte) {
    const n = carte.nouvelle
    nouvelleOuverte = n
    lues.add(n.lien)
    maj(carte.el, { lue: true })
    const morceaux = enPages(n.texte || n.resume, 620)
    if (livre) livre.ouvrir()
    maj(lecture, Object.assign({}, n, { morceaux, page: 0, pages: morceaux.length || 1, complet: false }))
    maj(boutonsLecture.suite, { texte: 'Suite ▸' })
    montrerLecture(true)
    // Le livre s'ouvre au centre : si on regardait une colonne de côté, on ne le
    // verrait pas et le clic semblerait sans effet. Le regard revient vers lui.
    regarderDevant(true)
    chargerArticle(n)
  }

  // Le texte entier de l'article, lu par le serveur sur le site du journal :
  // de quoi lire jusqu'au bout sans sortir du casque. S'il ne vient pas (article
  // réservé aux abonnés, réseau), on garde le texte du flux, sans rien dire.
  async function chargerArticle(n) {
    if (!n.lien) return
    try {
      const res = await fetch('/api/article?url=' + encodeURIComponent(n.lien), { headers: { accept: 'application/json' } })
      if (!res.ok) return
      const { paragraphes } = await res.json()
      const texte = (paragraphes || []).join(' ')
      // Entre-temps, on a pu fermer l'article ou en ouvrir un autre.
      if (nouvelleOuverte !== n || texte.length <= (n.texte || n.resume || '').length) return
      const morceaux = enPages(texte, 620)
      const page = Math.min(lecture.donnees.page || 0, morceaux.length - 1)
      maj(lecture, { morceaux, page, pages: morceaux.length, complet: true })
      majBoutonsPages()
    } catch (e) { /* le texte du flux reste */ }
  }

  function majBoutonsPages() {
    const d = lecture.donnees
    maj(boutonsLecture.suite, { texte: d.page === d.pages - 1 ? '↺ Début' : 'Suite ▸' })
    montrerLecture(true)
  }

  function pageSuivante() {
    const d = lecture.donnees
    if (!d || d.pages < 2) return
    maj(lecture, { page: (d.page + 1) % d.pages })
    majBoutonsPages()
  }

  function pagePrecedente() {
    const d = lecture.donnees
    if (!d || d.page < 1) return
    maj(lecture, { page: d.page - 1 })
    majBoutonsPages()
  }

  function fermer() {
    nouvelleOuverte = null
    montrerLecture(false)
  }

  // Article ou vidéo : hors VR, un onglet à côté. Dans le casque, le lien s'affiche
  // devant soi et le hub reste ouvert : on l'ouvre dans un panneau du Quest
  // (Panneaux instantanés), ou on choisit de sortir de la VR.
  function ouvrirDehors(lien, titre) {
    if (!lien || !/^https?:\/\//.test(lien)) return
    if (scene.is('vr-mode')) { montrerLien(lien, titre); return }
    window.open(lien, '_blank', 'noopener')
  }

  // Le lien à ouvrir à côté, posé devant la personne dans la salle où elle est.
  let panneauLien = null
  function adresseLisible(url) {
    try {
      const u = new URL(url)
      const chemin = (u.pathname + u.search).replace(/\/$/, '')
      return u.hostname.replace(/^www\./, '') + (chemin.length > 46 ? chemin.slice(0, 44) + '…' : chemin)
    } catch (e) { return url }
  }
  function fermerLien() {
    if (panneauLien && panneauLien.parentNode) panneauLien.parentNode.removeChild(panneauLien)
    panneauLien = null
    rafraichirCliquables()
  }
  function montrerLien(url, titre) {
    fermerLien()
    const salle = salles[salleCourante]
    if (!salle) return
    // Devant le regard, à 1,4 m, à hauteur des yeux, tourné vers la personne.
    const cam = document.getElementById('camera').object3D
    const oeil = new THREE.Vector3()
    cam.getWorldPosition(oeil)
    const devant = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()))
    devant.y = 0
    if (devant.lengthSq() < 1e-4) devant.set(0, 0, -1)
    devant.normalize()
    const g = document.createElement('a-entity')
    g.setAttribute('position', `${oeil.x + devant.x * 1.4} ${oeil.y - 0.1} ${oeil.z + devant.z * 1.4}`)
    g.setAttribute('rotation', `0 ${(Math.atan2(-devant.x, -devant.z) * 180) / Math.PI} 0`)
    salle.appendChild(g)
    panneauLien = g
    plaque(g, { w: 1.3, h: 0.62, dessin: 'lienPanneau', donnees: { titre: titre || '', adresse: adresseLisible(url) } })
    plaque(g, { w: 0.62, h: 0.16, dessin: 'bouton', donnees: { texte: 'Sortir et l’ouvrir ↗' }, position: '-0.33 -0.43 0', clic: () => {
      fermerLien()
      scene.exitVR()
      window.open(url, '_blank', 'noopener')
    } })
    plaque(g, { w: 0.5, h: 0.16, dessin: 'bouton', donnees: { texte: 'Fermer' }, position: '0.38 -0.43 0', clic: fermerLien })
    rafraichirCliquables()
  }

  DESSINS.lienPanneau = (ctx, W, H, d) => {
    // Plus opaque que les autres panneaux : il passe devant ce qu'on regardait.
    ctx.fillStyle = 'rgba(11,16,32,0.94)'
    T.chemin(ctx, 4, 4, W - 8, H - 8, 26); ctx.fill()
    verre(ctx, 4, 4, W - 8, H - 8, 26, { accent: C.cyan, dense: true })
    const m = W * 0.05
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.07}px ${SANS}`
    T.capitales(ctx, '↗ À ouvrir dans un panneau à côté', m, H * 0.15)
    let y = H * 0.3
    if (d.titre) {
      ctx.fillStyle = C.texte
      ctx.font = `600 ${H * 0.085}px ${SANS}`
      y = paragraphe(ctx, d.titre, m, y, W - 2 * m, H * 0.1, 2) + H * 0.02
    }
    // L'adresse n'a pas d'espaces : on la coupe lettre à lettre, sur deux lignes au plus.
    ctx.fillStyle = C.cyan
    ctx.font = `600 ${H * 0.09}px ${SANS}`
    const lignes = ['']
    for (const ch of d.adresse || '') {
      const l = lignes.length - 1
      if (ctx.measureText(lignes[l] + ch).width > W - 2 * m) { if (lignes.length === 2) { lignes[l] = lignes[l].slice(0, -1) + '…'; break } lignes.push('') }
      lignes[lignes.length - 1] += ch
    }
    const y0 = Math.max(y + H * 0.08, H * 0.52)
    lignes.forEach((l, i) => ctx.fillText(l, m, y0 + i * H * 0.11))
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.06}px ${SANS}`
    paragraphe(ctx, 'Ouvre le navigateur dans un panneau à côté et tape cette adresse : le hub reste ouvert ici.', m, H * 0.84, W - 2 * m, H * 0.075, 2)
  }

  // La une : le titre le plus récent parmi ceux qu'on n'a pas encore vus, de
  // préférence un qui se lit dans le casque ou propose une vidéo.
  function choisirUne(rubriques) {
    const toutes = rubriques.flatMap((r) => r.neuves)
    if (!toutes.length) return null
    const t = (n) => (n.publie ? Date.parse(n.publie) : 0)
    const riches = toutes.filter((n) => n.texte || n.video)
    return (riches.length ? riches : toutes).slice().sort((a, b) => t(b) - t(a))[0]
  }

  async function chargerNouvelles(parColonne) {
    try {
      maj(une.el, { sous: 'Chargement…', titre: null })
      const res = await fetch('/api/actualites', { headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const donnees = await res.json()
      let total = 0
      let recus = 0
      const rubriques = (donnees.rubriques || []).map((r) => {
        recus += r.nouvelles.length
        return Object.assign({}, r, { neuves: r.nouvelles.filter((n) => !vus[n.lien]) })
      })
      const alaUne = choisirUne(rubriques)
      for (const r of rubriques) {
        const els = parColonne[r.id]
        if (!els) continue
        const neuves = r.neuves.filter((n) => n !== alaUne)
        els.forEach((el, k) => {
          const n = neuves[k]
          const carte = cartes.find((c) => c.el === el)
          carte.nouvelle = n || null
          if (n) total++
          maj(el, n ? Object.assign({ vide: null, lue: lues.has(n.lien) }, n) : { vide: 'Rien de neuf ici depuis ta dernière visite.', titre: null, lien: null })
        })
      }
      const quand = new Date(donnees.misAJour)
      const jour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(quand)
      const heure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(quand)
      if (alaUne) total++
      une.nouvelle = alaUne
      maj(une.el, Object.assign(
        { edition: `${jour.charAt(0).toUpperCase() + jour.slice(1)} · édition de ${heure} · ${total} titre${total > 1 ? 's' : ''} nouveau${total > 1 ? 'x' : ''} pour toi` },
        alaUne
          ? Object.assign({}, alaUne, { sous: null })
          : {
              titre: null,
              sous: recus
                ? 'Tu es à jour : rien de neuf depuis ta dernière visite. Reviens plus tard.'
                : 'Les sources ne répondent pas pour l’instant. Reviens un peu plus tard.',
            },
      ))
    } catch (e) {
      console.warn('[hub] nouvelles indisponibles', e)
      maj(une.el, { titre: null, edition: '', sous: 'Les nouvelles ne sont pas disponibles pour l’instant.' })
      cartes.forEach((c) => maj(c.el, { vide: 'Indisponible.', titre: null }))
    }
  }

  // Une salle qui est un autre site (Cieux Ouverts, Poum Tchak) : on quitte le
  // Hub pour y aller. Dans le casque, on sort du mode VR d'abord.
  // Passer sur un autre site (Cieux Ouverts, Poum Tchak).
  // - Hors du mode VR (le Hub est une fenêtre, sur le Quest ou un ordinateur) :
  //   le site s'ouvre dans une nouvelle fenêtre, à côté ; le Hub reste là.
  // - En VR : comme on change de salle, le son s'éteint en fondu, la vue
  //   s'assombrit, puis on y va (le casque ne sait pas montrer une autre page
  //   dans la scène).
  let enPartance = false
  async function ouvrirLien(url) {
    if (!/^https:\/\//.test(url) || enPartance) return
    if (!scene.is('vr-mode')) {
      // Tout de suite, dans le geste : sinon le navigateur bloque la fenêtre.
      // (Avec « noopener », window.open renvoie toujours null : on coupe le lien après.)
      const fenetre = window.open(url, '_blank')
      if (fenetre) { try { fenetre.opener = null } catch (e) { /* déjà coupé */ } return }
    }
    // Dans le casque : le lien s'affiche devant soi, le hub reste ouvert.
    if (scene.is('vr-mode')) { montrerLien(url); return }
    enPartance = true
    if (window.Ambiance) window.Ambiance.salle(null)
    await fondu(0, 1, 450)
    if (scene.is('vr-mode')) scene.exitVR()
    window.location.href = url
  }
  // Retour par le bouton Précédent : le navigateur peut rendre la page telle
  // qu'on l'a laissée, voile noir compris. On rallume la salle et son son.
  window.addEventListener('pageshow', (ev) => {
    if (!ev.persisted || !enPartance) return
    enPartance = false
    if (window.Ambiance) window.Ambiance.salle(salleCourante)
    fondu(1, 0, 380)
  })

  // ---- Apprendre -----------------------------------------------------------------
  //
  // Faire le point sur sa culture générale, puis la rattraper. Une série de 12
  // questions ; après chaque réponse, une explication courte (c'est elle qui
  // fait apprendre). Pas de note globale ni de série : une carte par domaine
  // qui dit où creuser. Les questions ratées reviennent aux visites suivantes.
  // L'historique reste dans ce navigateur (pas encore dans Supabase).

  const CLE = 'horizon-ouvert.apprendre.v1'
  const SERIE = 12
  const banque = window.SAVOIRS || { domaines: [], questions: [] }
  let memoire = { h: {} }
  let memoireLisible = true
  try {
    const brut = localStorage.getItem(CLE)
    if (brut) memoire = JSON.parse(brut)
    if (!memoire || typeof memoire.h !== 'object') throw new Error('format')
  } catch (e) {
    // Ne jamais écraser ce qu'on n'a pas réussi à lire.
    memoireLisible = false
    memoire = { h: {} }
    console.warn('[hub] historique illisible, il ne sera pas modifié', e)
  }
  function noter(id, juste) {
    ;(memoire.h[id] = memoire.h[id] || []).push({ ok: juste, t: Date.now() })
    if (!memoireLisible) return
    try { localStorage.setItem(CLE, JSON.stringify(memoire)) } catch (e) { /* stockage indisponible : la séance continue */ }
  }
  const derniere = (id) => { const l = memoire.h[id]; return l && l.length ? l[l.length - 1] : null }

  function melanger(liste) {
    const a = liste.slice()
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
    return a
  }

  // D'abord ce qui a été raté, puis du neuf en passant d'un domaine à l'autre
  // (niveaux croissants), puis ce qui est su depuis le plus longtemps.
  function composerSerie() {
    const qs = banque.questions
    const ratees = melanger(qs.filter((q) => derniere(q.id) && !derniere(q.id).ok)).slice(0, SERIE / 2)
    const neuves = []
    const parDomaine = banque.domaines.map((d) => qs.filter((q) => q.d === d.id && !derniere(q.id)).sort((a, b) => a.n - b.n))
    for (let rang = 0; parDomaine.some((l) => l.length > rang); rang++) {
      for (const l of melanger(parDomaine)) if (l[rang]) neuves.push(l[rang])
    }
    // Une question sue ne revient qu'après un mois : pas de répétition inutile.
    const UN_MOIS = 30 * 24 * 3600 * 1000
    const sues = qs.filter((q) => derniere(q.id) && derniere(q.id).ok && Date.now() - derniere(q.id).t > UN_MOIS).sort((a, b) => derniere(a.id).t - derniere(b.id).t)
    const serie = []
    for (const q of [...ratees, ...neuves, ...sues]) if (serie.length < SERIE && !serie.includes(q)) serie.push(q)
    return serie
  }

  function carteDomaines() {
    return banque.domaines.map((d) => {
      const vues = banque.questions.filter((q) => q.d === d.id && derniere(q.id))
      const justes = vues.filter((q) => derniere(q.id).ok).length
      const etat = vues.length < 2 ? 'À découvrir' : justes / vues.length >= 0.75 ? 'Solide' : 'À consolider'
      return { nom: d.nom, etat, detail: vues.length ? `${justes} juste${justes > 1 ? 's' : ''} sur ${vues.length} vue${vues.length > 1 ? 's' : ''}` : 'pas encore abordé' }
    })
  }

  function savoirDuJour() {
    const qs = banque.questions
    if (!qs.length) return null
    const auj = new Date()
    const jour = Math.floor(Date.UTC(auj.getFullYear(), auj.getMonth(), auj.getDate()) / 86400000)
    // Un pas premier avec la taille de la banque : on parcourt tout avant de revoir.
    return qs[(jour * 7) % qs.length]
  }

  const NOMS = Object.fromEntries(banque.domaines.map((d) => [d.id, d.nom]))

  DESSINS.apprQuestion = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 32, { dense: true })
    const m = 50
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `500 ${H * 0.06}px ${SANS}`
    ctx.fillText(d.sur || '', m, H * 0.13)
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.095}px ${SERIF}`
    let y = paragraphe(ctx, d.titre, m, H * 0.29, W - 2 * m, H * 0.115, 3)
    if (d.texte) {
      ctx.fillStyle = d.ton === 'juste' ? C.juste : C.clair
      ctx.font = `${H * 0.068}px ${SERIF}`
      paragraphe(ctx, d.texte, m, y + H * 0.03, W - 2 * m, H * 0.088, 6)
    }
  }

  DESSINS.choix = (ctx, W, H, d) => {
    if (d.etat === 'juste') rect(ctx, 4, 4, W - 8, H - 8, H * 0.35, C.juste, null)
    else if (d.etat === 'fausse') rect(ctx, 4, 4, W - 8, H - 8, H * 0.35, 'rgba(86,96,122,0.75)', null)
    else verre(ctx, 4, 4, W - 8, H - 8, H * 0.35, { accent: d.etat === 'eteinte' ? null : C.cyan, leger: d.etat === 'eteinte' })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = d.etat === 'juste' ? C.nuit : d.etat === 'eteinte' ? C.doux : C.texte
    const marque = d.etat === 'juste' ? '✓  ' : d.etat === 'fausse' ? '·  ' : ''
    let t = marque + (d.texte || '')
    // On réduit la police (jusqu'aux deux tiers) avant de couper le texte.
    let taille = H * (d.grand ? 0.42 : 0.34)
    ctx.font = `${taille}px ${SANS}`
    while (ctx.measureText(t).width > W - 60 && taille > H * 0.23) { taille *= 0.94; ctx.font = `${taille}px ${SANS}` }
    while (ctx.measureText(t).width > W - 60 && t.length > 4) t = t.slice(0, -2) + '…'
    ctx.fillText(t, 30, H / 2 + 2)
  }

  DESSINS.savoir = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 30)
    const m = 36
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.05}px ${SANS}`
    T.capitales(ctx, 'Le savoir du jour', m, H * 0.1)
    if (!d.q) return
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.045}px ${SANS}`
    ctx.fillText(NOMS[d.q.d] || '', m, H * 0.17)
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.062}px ${SERIF}`
    let y = paragraphe(ctx, d.q.q, m, H * 0.27, W - 2 * m, H * 0.075, 3)
    ctx.fillStyle = C.juste
    ctx.font = `600 ${H * 0.055}px ${SANS}`
    y = paragraphe(ctx, '→ ' + d.q.r[0], m, y + H * 0.02, W - 2 * m, H * 0.07, 2)
    ctx.fillStyle = C.clair
    ctx.font = `${H * 0.05}px ${SERIF}`
    paragraphe(ctx, d.q.e, m, y + H * 0.03, W - 2 * m, H * 0.064, 7)
  }

  // Tableau de gare : l'heure qu'il est, puis les titres du moment (vrais, pas inventés).
  // Une caméra : une fenêtre sur le monde, qui s'ouvre dans un onglet.
  DESSINS.camera = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 26, { accent: C.cyan })
    const m = 28
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.075}px ${SANS}`
    T.capitales(ctx, '● Caméra publique', m, H * 0.17)
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.13}px ${SERIF}`
    const y = paragraphe(ctx, d.nom, m, H * 0.36, W - 2 * m, H * 0.15, 2)
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.085}px ${SANS}`
    paragraphe(ctx, d.detail, m, y + H * 0.02, W - 2 * m, H * 0.1, 3)
    ctx.fillStyle = C.cyan
    ctx.font = `500 ${H * 0.085}px ${SANS}`
    ctx.fillText(d.source + '  ·  ouvrir ▸', m, H * 0.93)
  }

  DESSINS.departs = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 22, { dense: true })
    const m = 40
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.075}px ${SANS}`
    T.capitales(ctx, 'Départs', m, H * 0.13)
    ctx.textAlign = 'right'
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.085}px ${SANS}`
    ctx.fillText(d.heure || '', W - m, H * 0.13)
    ctx.textAlign = 'left'
    const lignes = d.lignes || []
    // Chaque titre en entier, coupé entre deux mots, jamais tronqué : un départ
    // qui ne tient plus en bas du tableau n'est pas affiché du tout.
    const colonne = H * 0.3
    const largeur = W - m * 2 - colonne
    const interligne = H * 0.068
    let y = H * 0.27
    for (const l of lignes) {
      ctx.font = `${H * 0.056}px ${SANS}`
      const morceaux = couper(ctx, l.titre, largeur)
      if (y + (morceaux.length - 1) * interligne > H - m * 0.6) break
      ctx.fillStyle = C.or
      ctx.font = `600 ${H * 0.056}px ${SANS}`
      ctx.fillText(l.heure, m, y)
      ctx.fillStyle = C.texte
      ctx.font = `${H * 0.056}px ${SANS}`
      morceaux.forEach((t, k) => ctx.fillText(t, m + colonne, y + k * interligne))
      y += morceaux.length * interligne + H * 0.04
    }
    if (!lignes.length) {
      ctx.fillStyle = C.doux
      ctx.font = `${H * 0.07}px ${SANS}`
      ctx.fillText(d.sous || 'Chargement des titres…', m, H * 0.4)
    }
  }

  DESSINS.carteCulture = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 30)
    const m = 36
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.05}px ${SANS}`
    T.capitales(ctx, 'Où j’en suis', m, H * 0.1)
    const lignes = d.lignes || []
    const pas = (H * 0.84) / Math.max(lignes.length, 1)
    lignes.forEach((l, i) => {
      const y = H * 0.2 + i * pas
      ctx.fillStyle = C.texte
      ctx.font = `600 ${H * 0.052}px ${SANS}`
      ctx.fillText(l.nom, m, y)
      ctx.font = `600 ${H * 0.042}px ${SANS}`
      ctx.fillStyle = l.etat === 'Solide' ? C.juste : l.etat === 'À consolider' ? C.or : C.doux
      ctx.fillText(l.etat, m, y + H * 0.055)
      const x = m + ctx.measureText(l.etat).width
      ctx.fillStyle = C.doux
      ctx.font = `${H * 0.042}px ${SANS}`
      ctx.fillText(' · ' + l.detail, x, y + H * 0.055)
    })
  }

  function construireApprendre() {
    const s = nouvelleSalle('apprendre')
    const panneau = plaque(s, { w: 2.4, h: 1.0, dessin: 'apprQuestion', position: '0 2.05 -2.5' })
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
    plaque(g, { w: 1.5, h: 1.3, dessin: 'savoir', donnees: { q: savoirDuJour() }, position: '0 1.75 0' })
    plaque(g, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.85 0', rotation: '-20 0 0', clic: () => allerA('hub') })

    const droite = surCercle(58, 2.8, 0)
    const dr = document.createElement('a-entity')
    dr.setAttribute('position', droite.position)
    dr.setAttribute('rotation', droite.rotation)
    s.appendChild(dr)
    const carte = plaque(dr, { w: 1.5, h: 1.3, dessin: 'carteCulture', donnees: { lignes: carteDomaines() }, position: '0 1.75 0' })

    let mode = 'accueil' // accueil | question | reponse | fin
    let serie = []
    let rang = 0
    let ordre = [] // ordre affiché des réponses de la question courante
    let vuesSeance = 0
    let justesSeance = 0

    function montrerChoix(oui) {
      choix.forEach((el) => { el.setAttribute('visible', oui); el.dataset.clic = oui && mode === 'question' ? '1' : '' })
      rafraichirCliquables()
    }

    function accueil() {
      mode = 'accueil'
      const dejaVu = Object.keys(memoire.h).length > 0
      maj(panneau, {
        sur: 'Apprendre',
        titre: dejaVu ? 'On reprend ?' : 'Faire le point sur sa culture générale',
        texte: (dejaVu
          ? 'Une nouvelle série de 12 questions : d’abord celles qui t’ont échappé, puis du neuf.'
          : '12 questions, environ 5 minutes, sur six domaines : histoire, géographie, sciences, lettres et arts, économie, institutions.')
          + ' Pas de note : après chaque réponse, une courte explication. La carte à droite montre où creuser.'
          + (memoireLisible ? '' : ' (Ton historique n’a pas pu être lu : cette séance ne sera pas enregistrée.)'),
      })
      maj(action, { texte: 'Commencer', plein: true })
      montrerChoix(false)
    }

    function poser() {
      mode = 'question'
      const q = serie[rang]
      ordre = melanger([0, 1, 2])
      maj(panneau, { sur: `${NOMS[q.d] || ''} · question ${rang + 1} sur ${serie.length}`, titre: q.q, texte: '', ton: null })
      choix.forEach((el, k) => maj(el, { texte: q.r[ordre[k]], etat: '' }))
      action.setAttribute('visible', false)
      action.dataset.clic = ''
      montrerChoix(true)
    }

    function repondre(k) {
      if (mode !== 'question') return
      mode = 'reponse'
      const q = serie[rang]
      const juste = ordre[k] === 0
      noter(q.id, juste)
      vuesSeance++
      if (juste) justesSeance++
      choix.forEach((el, i) => maj(el, { etat: ordre[i] === 0 ? 'juste' : i === k ? 'fausse' : 'eteinte' }))
      maj(panneau, { titre: juste ? 'Oui.' : `C’était : ${q.r[0]}.`, texte: q.e, ton: juste ? 'juste' : null })
      maj(carte, { lignes: carteDomaines() })
      maj(action, { texte: rang + 1 < serie.length ? 'Suivante' : 'Terminer', plein: true })
      action.setAttribute('visible', true)
      action.dataset.clic = '1'
      montrerChoix(true)
    }

    function fin() {
      mode = 'fin'
      const aRevoir = vuesSeance - justesSeance
      maj(panneau, {
        sur: 'Apprendre',
        titre: 'C’est assez pour aujourd’hui.',
        texte: `Tu as revu ${vuesSeance} notions.`
          + (aRevoir ? ` Les ${aRevoir > 1 ? aRevoir + ' qui t’ont échappé reviendront' : 'une qui t’a échappé reviendra'} à ta prochaine visite.` : ' Rien à revoir cette fois.')
          + ' Regarde la carte à droite : un domaine « à consolider » est un bon prochain pas.',
        ton: null,
      })
      maj(action, { texte: 'Encore une série', plein: false })
      montrerChoix(false)
    }

    function agir() {
      if (mode === 'accueil' || mode === 'fin') {
        serie = composerSerie()
        rang = 0
        vuesSeance = 0
        justesSeance = 0
        if (serie.length) poser()
        else {
          mode = 'fin'
          maj(panneau, { sur: 'Apprendre', titre: 'Tu as fait le tour pour l’instant.', texte: 'Toutes les questions sont sues depuis moins d’un mois. De nouvelles arriveront ; en attendant, le savoir du jour change chaque jour.', ton: 'juste' })
        }
      } else if (mode === 'reponse') {
        rang++
        if (rang < serie.length) poser()
        else fin()
      }
    }

    s.addEventListener('entree-salle', () => { if (mode !== 'question' && mode !== 'reponse') accueil() })
    accueil()
    return s
  }

  // ---- S'exercer -------------------------------------------------------------------
  //
  // Calcul, maths du collège, géométrie, raisonnement : des exercices fabriqués à la
  // volée par exercices.js, donc sans fin. Chaque compétence a 5 paliers ; deux justes
  // de suite font monter, deux erreurs de suite font redescendre. Après chaque réponse,
  // la méthode ; après une erreur, un autre exercice du même type tout de suite, pour
  // appliquer la méthode qu'on vient de lire. Pas de note globale ni de série : une
  // carte par compétence qui dit où reprendre. L'état reste dans ce navigateur.

  const EX = window.EXERCICES
  const CLE_EX = 'horizon-ouvert.exercer.v1'
  const SERIE_EX = 10
  let memEx = { c: {} }
  let memExLisible = true
  try {
    const brut = localStorage.getItem(CLE_EX)
    if (brut) memEx = JSON.parse(brut)
    if (!memEx || typeof memEx.c !== 'object') throw new Error('format')
  } catch (e) {
    // Ne jamais écraser ce qu'on n'a pas réussi à lire.
    memExLisible = false
    memEx = { c: {} }
    console.warn('[hub] paliers illisibles, ils ne seront pas modifiés', e)
  }
  function noterEx(id, juste) {
    memEx.c[id] = EX.apres(memEx.c[id], juste)
    if (!memExLisible) return
    try { localStorage.setItem(CLE_EX, JSON.stringify(memEx)) } catch (e) { /* stockage indisponible : la séance continue */ }
  }
  const palier = (id) => (memEx.c[id] ? memEx.c[id].niv : 1)

  // La prochaine compétence : d'abord un premier exercice dans celles jamais
  // abordées (dans l'ordre du programme), puis la plus basse en palier, en
  // donnant la priorité à ce qui vient d'être raté, sans répéter la précédente.
  function prochaineCompetence(theme, precedente) {
    const liste = EX.COMPETENCES.filter((c) => !theme || c.theme === theme)
    const jamais = liste.filter((c) => !memEx.c[c.id] && c.id !== precedente)
    if (jamais.length) return jamais[0].id
    const autres = liste.filter((c) => c.id !== precedente)
    const candidates = autres.length ? autres : liste
    const poids = (c) => { const e = memEx.c[c.id]; return e.niv + (e.suite < 0 ? -1 : 0) + Math.random() * 1.5 }
    return candidates.slice().sort((a, b) => poids(a) - poids(b))[0].id
  }

  function carteExercer(theme) {
    const liste = theme
      ? EX.COMPETENCES.filter((c) => c.theme === theme)
      // Au plus utile : les compétences les plus basses, celles déjà abordées d'abord.
      : EX.COMPETENCES.slice().sort((a, b) => (memEx.c[a.id] ? memEx.c[a.id].niv : 9) - (memEx.c[b.id] ? memEx.c[b.id].niv : 9)).slice(0, 7)
    return liste.map((c) => {
      const e = memEx.c[c.id]
      return { nom: c.nom, niv: e ? e.niv : 0, detail: e ? `palier ${e.niv} · ${e.err || 0} erreur${(e.err || 0) > 1 ? 's' : ''}` : 'pas encore abordé' }
    })
  }

  // Une figure de géométrie, dessinée dans la boîte (x, y, w, h).
  function figure(ctx, f, x, y, w, h) {
    const trait = C.trait
    ctx.save()
    ctx.strokeStyle = trait
    ctx.lineWidth = 4
    ctx.lineJoin = 'round'
    const pad = Math.min(w, h) * 0.14
    const etiquette = (t, px, py, align) => {
      if (!t) return
      ctx.fillStyle = t === '?' ? C.or : C.texte
      ctx.font = `600 ${Math.min(w, h) * (t === '?' ? 0.13 : 0.1)}px ${SANS}`
      ctx.textAlign = align || 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(t, px, py)
    }
    const poly = (pts) => { ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); ctx.stroke() }
    const pointille = (x1, y1, x2, y2) => { ctx.save(); ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore() }
    const L = x + pad, R = x + w - pad, T = y + pad, B = y + h - pad
    if (f.t === 'triangleRect') {
      poly([[L, B], [R, B], [L, T]])
      if (!f.douteux) { const k = Math.min(w, h) * 0.07; ctx.lineWidth = 3; ctx.strokeRect(L, B - k, k, k) }
      etiquette(f.a, (L + R) / 2, B + pad * 0.5)
      etiquette(f.b, L - pad * 0.5, (T + B) / 2)
      etiquette(f.c, (L + R) / 2 + pad * 0.5, (T + B) / 2 - pad * 0.3, 'left')
    } else if (f.t === 'triangle') {
      const sx = L + (R - L) * 0.35
      poly([[L, B], [R, B], [sx, T]])
      pointille(sx, T, sx, B)
      etiquette(f.base, (L + R) / 2, B + pad * 0.5)
      etiquette(f.h, sx + pad * 0.15, (T + B) / 2, 'left')
    } else if (f.t === 'angles') {
      const sx = f.iso ? (L + R) / 2 : L + (R - L) * 0.32
      poly([[L, B], [R, B], [sx, T]])
      etiquette(f.A, L + pad * 1.1, B - pad * 0.35)
      etiquette(f.B, R - pad * 1.1, B - pad * 0.35)
      etiquette(f.C, sx, T + pad * 0.85)
    } else if (f.t === 'rectangle') {
      poly([[L, T + pad * 0.6], [R, T + pad * 0.6], [R, B - pad * 0.6], [L, B - pad * 0.6]])
      etiquette(f.L, (L + R) / 2, B - pad * 0.1)
      etiquette(f.l, R + pad * 0.12, (T + B) / 2, 'left')
    } else if (f.t === 'trapeze') {
      const d = (R - L) * 0.22
      poly([[L, B], [R, B], [R - d * 0.6, T], [L + d, T]])
      pointille(L + d, T, L + d, B)
      etiquette(f.B, (L + R) / 2, B + pad * 0.5)
      etiquette(f.b, (L + R) / 2, T - pad * 0.45)
      etiquette(f.h, L + d + pad * 0.15, (T + B) / 2, 'left')
    } else if (f.t === 'cercle') {
      const cx = (L + R) / 2, cy = (T + B) / 2, r = Math.min(R - L, B - T) / 2
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
      ctx.fillStyle = trait; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill()
      if (f.inscrit) {
        const p1 = [cx + r * Math.cos(2.6), cy + r * Math.sin(2.6)], p2 = [cx + r * Math.cos(0.55), cy + r * Math.sin(0.55)], s = [cx + r * Math.cos(-1.7), cy + r * Math.sin(-1.7)]
        ctx.beginPath(); ctx.moveTo(...p1); ctx.lineTo(cx, cy); ctx.lineTo(...p2); ctx.stroke()
        ctx.strokeStyle = C.or; ctx.beginPath(); ctx.moveTo(...p1); ctx.lineTo(...s); ctx.lineTo(...p2); ctx.stroke()
        etiquette('?', s[0], s[1] + pad * 0.7)
      } else {
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + r, cy); ctx.stroke()
        etiquette(f.r, cx + r / 2, cy - pad * 0.35)
      }
    } else if (f.t === 'thales') {
      const A = [x + w * 0.5, T], Bp = [L, B], Cp = [R, B]
      const k = 0.45
      const M = [A[0] + (Bp[0] - A[0]) * k, A[1] + (Bp[1] - A[1]) * k], N = [A[0] + (Cp[0] - A[0]) * k, A[1] + (Cp[1] - A[1]) * k]
      poly([A, Bp, Cp])
      ctx.strokeStyle = C.or
      ctx.beginPath(); ctx.moveTo(...M); ctx.lineTo(...N); ctx.stroke()
      etiquette('A', A[0], A[1] - pad * 0.45)
      etiquette('B', Bp[0] - pad * 0.35, Bp[1] + pad * 0.3)
      etiquette('C', Cp[0] + pad * 0.35, Cp[1] + pad * 0.3)
      etiquette('M', M[0] - pad * 0.45, M[1])
      etiquette('N', N[0] + pad * 0.45, N[1])
    }
    ctx.restore()
  }

  // Nombre de lignes qu'un texte occupe à la police courante.
  function nbLignes(ctx, texte, largeur) {
    let n = 0
    let ligne = ''
    for (const mot of String(texte || '').split(/\s+/).filter(Boolean)) {
      const essai = ligne ? ligne + ' ' + mot : mot
      if (ctx.measureText(essai).width > largeur && ligne) { n++; ligne = mot } else ligne = essai
    }
    return n + (ligne ? 1 : 0)
  }
  // Écrit un texte dans une hauteur donnée, en réduisant la police s'il le faut :
  // la méthode doit se lire en entier, jamais coupée.
  function ajuste(ctx, texte, x, y, largeur, hauteur, grande, petite, style) {
    let t = grande
    for (; t > petite; t *= 0.93) {
      ctx.font = `${style || ''} ${t}px ${SERIF}`
      if (nbLignes(ctx, texte, largeur) * t * 1.24 <= hauteur) break
    }
    ctx.font = `${style || ''} ${t}px ${SERIF}`
    return paragraphe(ctx, texte, x, y + t * 0.9, largeur, t * 1.24, Math.max(1, Math.floor(hauteur / (t * 1.24))))
  }

  DESSINS.exercice = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 32, { dense: true })
    const m = 50
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = C.or
    ctx.font = `${H * 0.06}px ${SANS}`
    ctx.fillText(d.sur || '', m, H * 0.1)
    const avecFigure = !!d.fig
    if (avecFigure) figure(ctx, d.fig, W * 0.64, H * 0.12, W * 0.33, H * 0.44)
    const enReponse = !!d.verdict
    // La question : grande tant qu'on cherche, plus petite quand la méthode s'affiche.
    ctx.fillStyle = C.texte
    const hautQ = enReponse ? (avecFigure ? H * 0.44 : H * 0.26) : H * 0.8
    let y = ajuste(ctx, d.titre, m, H * 0.13, avecFigure ? W * 0.6 - m : W - 2 * m, hautQ, H * (enReponse ? 0.085 : 0.12), H * 0.055, '600')
    if (avecFigure && enReponse) y = Math.max(y, H * 0.58)
    if (enReponse) {
      ctx.fillStyle = d.ton === 'juste' ? C.juste : C.or
      ctx.font = `600 ${H * 0.07}px ${SANS}`
      y = paragraphe(ctx, d.verdict, m, y + H * 0.04, W - 2 * m, H * 0.08, 2)
    }
    if (d.texte) {
      ctx.fillStyle = C.clair
      ajuste(ctx, d.texte, m, y - H * 0.03, W - 2 * m, H * 0.96 - y, H * 0.075, H * 0.042)
    }
  }

  DESSINS.carteExercer = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 30)
    const m = 36
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.044}px ${SANS}`
    T.capitales(ctx, 'Où j’en suis · ' + (d.titre || ''), m, H * 0.09)
    const lignes = d.lignes || []
    const pas = Math.min((H * 0.84) / Math.max(lignes.length, 1), H * 0.2)
    const r = H * 0.014
    lignes.forEach((l, i) => {
      const y = H * 0.21 + i * pas
      ctx.fillStyle = C.texte
      ctx.font = `600 ${H * 0.052}px ${SANS}`
      ctx.fillText(l.nom, m, y)
      // Cinq points : le palier atteint. Ni score, ni total.
      for (let k = 0; k < EX.PALIERS; k++) {
        ctx.beginPath()
        ctx.arc(m + r + k * r * 3.2, y + H * 0.045, r, 0, Math.PI * 2)
        if (k < l.niv) { ctx.fillStyle = C.juste; ctx.fill() } else { ctx.strokeStyle = C.eteint; ctx.lineWidth = 3; ctx.stroke() }
      }
      ctx.fillStyle = C.doux
      ctx.font = `${H * 0.042}px ${SANS}`
      ctx.fillText(l.detail, m + EX.PALIERS * r * 3.2 + r, y + H * 0.06)
    })
  }

  function construireExercer() {
    const s = nouvelleSalle('exercer')
    if (!EX) return s
    const panneau = plaque(s, { w: 2.6, h: 1.35, dessin: 'exercice', position: '0 2.1 -2.6' })
    const choix = [0, 1, 2, 3].map((k) => plaque(s, {
      w: 1.28, h: 0.22, dessin: 'choix', donnees: { grand: true }, position: `${k % 2 ? 0.66 : -0.66} ${1.24 - Math.floor(k / 2) * 0.27} -2.5`,
      clic: () => repondre(k),
    }))
    const action = plaque(s, { w: 1.3, h: 0.2, dessin: 'bouton', donnees: { texte: 'Commencer', plein: true }, position: '0 0.66 -2.35', rotation: '-20 0 0', clic: () => agir() })

    // À gauche : que travailler.
    const gauche = surCercle(-58, 2.8, 0)
    const g = document.createElement('a-entity')
    g.setAttribute('position', gauche.position)
    g.setAttribute('rotation', gauche.rotation)
    s.appendChild(g)
    plaque(g, { w: 1.3, h: 0.18, dessin: 'entete', donnees: { texte: 'Travailler' }, position: '0 2.44 0' })
    const themes = [{ id: null, nom: 'Au plus utile' }, ...EX.THEMES]
    const boutons = themes.map((t, i) => ({ t, el: plaque(g, { w: 1.3, h: 0.22, dessin: 'bouton', donnees: { texte: t.nom, plein: i === 0 }, position: `0 ${2.18 - i * 0.28} 0`, clic: () => choisirTheme(t.id) }) }))
    plaque(g, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.7 0', rotation: '-20 0 0', clic: () => allerA('hub') })

    // À droite : où j'en suis.
    const droite = surCercle(58, 2.8, 0)
    const dr = document.createElement('a-entity')
    dr.setAttribute('position', droite.position)
    dr.setAttribute('rotation', droite.rotation)
    s.appendChild(dr)
    const carte = plaque(dr, { w: 1.5, h: 1.5, dessin: 'carteExercer', position: '0 1.7 0' })

    let theme = null
    let mode = 'accueil' // accueil | question | reponse | fin
    let ex = null
    let ordre = []
    let rang = 0
    let precedente = null
    let rate = false
    let depart = {} // paliers au début de la série, pour dire ce qui a bougé

    const nomTheme = () => (theme ? EX.THEMES.find((t) => t.id === theme).nom : 'Au plus utile')
    const rafraichirCarte = () => maj(carte, { titre: nomTheme(), lignes: carteExercer(theme) })

    function montrerChoix(oui) {
      choix.forEach((el) => { el.setAttribute('visible', oui); el.dataset.clic = oui && mode === 'question' ? '1' : '' })
      rafraichirCliquables()
    }
    function montrerAction(texte, plein) {
      maj(action, { texte, plein })
      action.setAttribute('visible', true)
      action.dataset.clic = '1'
      rafraichirCliquables()
    }

    function accueil() {
      mode = 'accueil'
      maj(panneau, {
        sur: 'S’exercer · ' + nomTheme(),
        titre: 'Calcul, maths, géométrie, raisonnement : sans fin.',
        fig: null, verdict: '',
        texte: 'Les exercices sont fabriqués à la volée, il y en a toujours un nouveau. Chaque compétence a 5 paliers : deux réponses justes de suite font monter, deux erreurs font redescendre. '
          + 'Après chaque réponse, la méthode ; après une erreur, un autre du même type tout de suite, pour l’appliquer. Choisis à gauche quoi travailler.'
          + (memExLisible ? '' : ' (Tes paliers n’ont pas pu être lus : cette séance ne sera pas enregistrée.)'),
      })
      montrerAction('Commencer', true)
      montrerChoix(false)
      rafraichirCarte()
    }

    function choisirTheme(id) {
      theme = id
      boutons.forEach((b) => maj(b.el, { plein: b.t.id === id }))
      rafraichirCarte()
      // Changer de thème en cours de route : on repart sur une nouvelle série.
      if (mode === 'question' || mode === 'reponse') nouvelleSerie()
      else maj(panneau, { sur: 'S’exercer · ' + nomTheme() })
    }

    function nouvelleSerie() {
      rang = 0
      precedente = null
      rate = false
      depart = Object.fromEntries(EX.COMPETENCES.map((c) => [c.id, memEx.c[c.id] ? memEx.c[c.id].niv : 0]))
      poser()
    }

    function poser() {
      mode = 'question'
      const id = rate && precedente ? precedente : prochaineCompetence(theme, precedente)
      // Jamais deux fois de suite la même question.
      const avant = ex && ex.q
      for (let i = 0; i < 6 && (!ex || ex.q === avant); i++) ex = EX.generer(id, palier(id))
      const comp = EX.COMPETENCES.find((c) => c.id === id)
      ordre = melanger([0, 1, 2, 3])
      maj(panneau, {
        sur: `${comp.nom} · palier ${ex.n} · ${rang + 1} sur ${SERIE_EX}` + (rate ? ' · un autre du même type' : ''),
        titre: ex.q, fig: ex.fig || null, verdict: '', texte: '', ton: null,
      })
      choix.forEach((el, k) => maj(el, { texte: ex.r[ordre[k]], etat: '' }))
      action.setAttribute('visible', false)
      action.dataset.clic = ''
      montrerChoix(true)
    }

    function repondre(k) {
      if (mode !== 'question') return
      mode = 'reponse'
      const juste = ordre[k] === 0
      const avant = palier(ex.c)
      noterEx(ex.c, juste)
      const apres = palier(ex.c)
      precedente = ex.c
      rate = !juste
      choix.forEach((el, i) => maj(el, { etat: ordre[i] === 0 ? 'juste' : i === k ? 'fausse' : 'eteinte' }))
      const bouge = apres > avant ? ` Palier ${apres} : la suite sera un peu plus difficile.` : apres < avant ? ` On redescend au palier ${apres} pour consolider.` : ''
      // Après une erreur : la méthode, puis le prérequis le plus fragile s'il y en a un.
      const revoir = juste ? null : EX.prerequisFaible(ex.c, memEx.c)
      const conseil = revoir ? ` Pour cette notion, reprends d’abord : ${revoir.nom} (palier ${memEx.c[revoir.id].niv} sur ${EX.PALIERS}).` : ''
      maj(panneau, { verdict: (juste ? 'Oui.' : `C’était : ${ex.r[0]}.`) + bouge, texte: ex.e + conseil, ton: juste ? 'juste' : null })
      rafraichirCarte()
      montrerAction(rang + 1 < SERIE_EX ? (juste ? 'Suivant' : 'Un autre du même type') : 'Terminer', true)
      montrerChoix(true)
    }

    function fin() {
      mode = 'fin'
      const montees = EX.COMPETENCES.filter((c) => memEx.c[c.id] && memEx.c[c.id].niv > Math.max(depart[c.id], 1))
        .map((c) => `${c.nom} : palier ${Math.max(depart[c.id], 1)} → ${memEx.c[c.id].niv}`)
      maj(panneau, {
        sur: 'S’exercer · ' + nomTheme(),
        titre: 'Dix de faits.',
        fig: null, verdict: '', ton: null,
        texte: (montees.length ? 'Ce qui a progressé : ' + montees.join(' ; ') + '. ' : '')
          + 'Tu peux continuer : il y en a toujours d’autres. La carte à droite montre où reprendre ; un palier bas est un bon prochain pas.',
      })
      montrerAction('Encore dix', false)
      montrerChoix(false)
    }

    function agir() {
      if (mode === 'accueil' || mode === 'fin') nouvelleSerie()
      else if (mode === 'reponse') {
        rang++
        if (rang < SERIE_EX) poser()
        else fin()
      }
    }

    s.addEventListener('entree-salle', () => { if (mode !== 'question' && mode !== 'reponse') accueil() })
    accueil()
    return s
  }

  // ---- Une classe ----------------------------------------------------------------
  //
  // Pièce fermée : sol, murs, plafond, tableau, bureaux alignés, une fenêtre.
  // La leçon du jour suit la méthode : expliquer une notion qui manque (repérée
  // dans Repérage ou ratée dans Apprendre), puis la faire pratiquer avec une
  // question du même domaine, puis s'arrêter. On repart avec une phrase.
  // Sans lacune connue, la leçon part du savoir du jour.

  DESSINS.tableau = (ctx, W, H, d) => {
    // Un tableau d'ardoise : bleu nuit profond, cadre doré discret, craie claire.
    rect(ctx, 4, 4, W - 8, H - 8, 18, '#0E1628', T.alpha(C.or, 0.35))
    const m = 56
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.05}px ${SANS}`
    T.capitales(ctx, d.sur || 'La leçon du jour', m, H * 0.1)
    if (d.domaine) {
      ctx.fillStyle = C.doux
      ctx.font = `${H * 0.045}px ${SANS}`
      ctx.fillText(d.domaine, m, H * 0.17)
    }
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.07}px ${SERIF}`
    let y = paragraphe(ctx, d.titre || '', m, H * 0.29, W - 2 * m, H * 0.085, 3)
    if (d.cle) {
      ctx.fillStyle = C.juste
      ctx.font = `600 ${H * 0.06}px ${SANS}`
      y = paragraphe(ctx, '→ ' + d.cle, m, y + H * 0.02, W - 2 * m, H * 0.075, 2)
    }
    if (d.texte) {
      ctx.fillStyle = C.clair
      ctx.font = `${H * 0.054}px ${SERIF}`
      paragraphe(ctx, d.texte, m, y + H * 0.04, W - 2 * m, H * 0.07, 7)
    }
  }

  function jourLocal() {
    const auj = new Date()
    return Math.floor(Date.UTC(auj.getFullYear(), auj.getMonth(), auj.getDate()) / 86400000)
  }

  function construireClasse() {
    const s = nouvelleSalle('classe')
    s.innerHTML = `
      <a-plane position="0 -0.2 -3" rotation="-90 0 0" width="10" height="8" color="${V.classeSol}" roughness="0.9"></a-plane>
      <a-plane position="0 3.2 -3" rotation="90 0 0" width="10" height="8" color="${V.classePlafond}"></a-plane>
      <a-plane position="0 1.6 -7" rotation="0 0 0" width="10" height="3.2" color="${V.classeMur}"></a-plane>
      <a-plane position="-5 1.6 -3" rotation="0 90 0" width="8" height="3.2" color="${V.classeMur}"></a-plane>
      <a-plane position="5 1.6 -3" rotation="0 -90 0" width="8" height="3.2" color="${V.classeMur}"></a-plane>
      <a-plane position="0 1.6 1" rotation="0 180 0" width="10" height="3.2" color="${V.classeMur}"></a-plane>
      <a-box position="0 1.42 -3.55" width="2.9" height="0.03" depth="0.06" color="${V.classeTablette}" material="emissive: ${C.or}; emissiveIntensity: 0.25"></a-box>
      <a-cylinder position="-1.3 0.7 -3.6" radius="0.025" height="1.4" color="${V.classeBureau}"></a-cylinder>
      <a-cylinder position="1.3 0.7 -3.6" radius="0.025" height="1.4" color="${V.classeBureau}"></a-cylinder>
    `
    // Fenêtre : un rectangle plus clair dans le mur du fond, ciel derrière.
    const fenetre = document.createElement('a-plane')
    fenetre.setAttribute('position', '3.3 1.7 -6.95')
    fenetre.setAttribute('width', '1.9')
    fenetre.setAttribute('height', '1.8')
    fenetre.setAttribute('color', V.classeFenetre)
    fenetre.setAttribute('material', `emissive: ${V.classeFenetre}; emissiveIntensity: 0.15`)
    s.appendChild(fenetre)
    // Bureaux : trois rangées de deux, derrière la personne et sur les côtés.
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
      const b = document.createElement('a-box')
      b.setAttribute('position', `${-2.6 + c * 5.2} 0.72 ${-4.2 + r * 1.3}`)
      b.setAttribute('width', '1.1')
      b.setAttribute('height', '0.05')
      b.setAttribute('depth', '0.6')
      b.setAttribute('color', V.classeBureau)
      s.appendChild(b)
    }
    // Le tableau, sur pieds, assez près pour être lu depuis sa place.
    const tableau = plaque(s, { w: 2.9, h: 1.45, dessin: 'tableau', donnees: {}, position: '0 2.17 -3.58' })
    // Les réponses, sur le pupitre devant soi.
    const choix = [0, 1, 2].map((k) => plaque(s, {
      w: 2.0, h: 0.19, dessin: 'choix', position: `0 ${1.34 - k * 0.23} -2.3`,
      clic: () => repondre(k),
    }))
    const action = plaque(s, { w: 1.2, h: 0.2, dessin: 'bouton', donnees: { texte: 'À toi de pratiquer', plein: true }, position: '0 0.66 -2.0', rotation: '-20 0 0', clic: () => agir() })
    plaque(s, { w: 1.0, h: 0.22, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '-1.5 0.66 -1.8', rotation: '-20 30 0', clic: () => allerA('hub') })

    let mode = 'notion' // notion | pratique | reponse | fin
    let lecon = null
    let ordre = []

    function montrer(el, oui) { el.setAttribute('visible', oui); el.dataset.clic = oui ? '1' : '' }
    function montrerChoix(oui, cliquables) {
      choix.forEach((el) => { el.setAttribute('visible', oui); el.dataset.clic = oui && cliquables ? '1' : '' })
    }

    function preparer() {
      const R = window.REPERAGE
      const etat = R ? R.lire().etat : null
      lecon = R ? R.lecon(etat, banque, derniere, jourLocal()) : (savoirDuJour() ? { notion: savoirDuJour(), pratique: null, source: 'savoir' } : null)
    }

    function notion() {
      mode = 'notion'
      preparer()
      montrerChoix(false)
      if (!lecon) {
        maj(tableau, { sur: 'La leçon du jour', titre: 'Pas de leçon pour l’instant.', texte: '' })
        montrer(action, false)
        rafraichirCliquables()
        return
      }
      const n = lecon.notion
      maj(tableau, {
        sur: lecon.source === 'lacune' ? 'La leçon du jour · une notion qui t’a échappé' : 'La leçon du jour',
        domaine: NOMS[n.d] || '',
        titre: n.q,
        cle: n.r[0],
        texte: n.e,
      })
      maj(action, { texte: lecon.pratique ? 'À toi de pratiquer' : 'J’ai compris', plein: true })
      montrer(action, true)
      rafraichirCliquables()
    }

    function pratique() {
      mode = 'pratique'
      const q = lecon.pratique
      ordre = melanger([0, 1, 2])
      maj(tableau, { sur: 'À toi', domaine: NOMS[q.d] || '', titre: q.q, cle: '', texte: '' })
      choix.forEach((el, k) => maj(el, { texte: q.r[ordre[k]], etat: '' }))
      montrerChoix(true, true)
      montrer(action, false)
      rafraichirCliquables()
    }

    function repondre(k) {
      if (mode !== 'pratique') return
      mode = 'reponse'
      const q = lecon.pratique
      const juste = ordre[k] === 0
      noter(q.id, juste)
      choix.forEach((el, i) => maj(el, { etat: ordre[i] === 0 ? 'juste' : i === k ? 'fausse' : 'eteinte' }))
      maj(tableau, { titre: juste ? 'Oui.' : `C’était : ${q.r[0]}.`, cle: '', texte: q.e })
      maj(action, { texte: 'Terminer', plein: true })
      montrer(action, true)
      montrerChoix(true, false)
      rafraichirCliquables()
    }

    function fin() {
      mode = 'fin'
      const n = lecon.notion
      maj(tableau, {
        sur: 'La leçon du jour',
        domaine: NOMS[n.d] || '',
        titre: 'C’est assez pour aujourd’hui.',
        cle: '',
        texte: `À emporter : ${n.q.replace(/\s*\?$/, '')} ? ${n.r[0]}. Demain, une autre leçon t’attendra ici.`,
      })
      montrerChoix(false)
      maj(action, { texte: '↩  Retour au Hub', plein: false })
      montrer(action, true)
      rafraichirCliquables()
    }

    function agir() {
      if (mode === 'notion') { if (lecon && lecon.pratique) pratique(); else fin() }
      else if (mode === 'reponse') fin()
      else if (mode === 'fin') allerA('hub')
    }

    s.addEventListener('entree-salle', () => { if (mode !== 'pratique' && mode !== 'reponse') notion() })
    notion()
    return s
  }

  // ---- Une gare ------------------------------------------------------------------
  //
  // Un quai couvert, un train qui passe au loin, et un tableau des départs où
  // s'affichent les titres du moment, chargés à l'entrée.

  function construireGare() {
    const s = nouvelleSalle('gare')
    s.innerHTML = `
      <a-box position="0 -0.2 -4" width="12" height="0.1" depth="6" color="${V.quai}" roughness="0.9"></a-box>
      <a-box position="0 0.6 -8" width="12" height="1.2" depth="0.2" color="${V.voie}" material="emissive: ${V.voie}; emissiveIntensity: 0.6"></a-box>
      <a-box position="0 3.9 -4" width="12" height="0.2" depth="8" color="${V.auvent}"></a-box>
      <a-cylinder position="-5.4 2 -4" radius="0.08" height="4" color="${V.pilier}"></a-cylinder>
      <a-cylinder position="5.4 2 -4" radius="0.08" height="4" color="${V.pilier}"></a-cylinder>
      <a-box position="0 -0.14 -6.9" width="12" height="0.02" depth="0.05" color="${V.quaiBord}" material="emissive: ${C.or}; emissiveIntensity: 0.2"></a-box>
    `
    // Quai : un banc.
    const banc = document.createElement('a-box')
    banc.setAttribute('position', '3.6 0.35 -3.6')
    banc.setAttribute('width', '1.8'); banc.setAttribute('height', '0.08'); banc.setAttribute('depth', '0.5')
    banc.setAttribute('color', V.banc)
    s.appendChild(banc)
    // Tableau des départs, suspendu au-dessus du quai, assez près pour être lu.
    const tableau = plaque(s, { w: 3.0, h: 1.8, dessin: 'departs', donnees: { sous: 'Chargement des titres…', heure: '' }, position: '0 1.85 -4.4' })
    // Toucher le tableau mène aux Actualités, où chaque titre se lit en entier.
    tableau.dataset.clic = '1'
    tableau.setAttribute('survol', '')
    tableau.addEventListener('click', () => allerA('actualites'))
    // La destination du jour, sur un panneau du quai, à droite : une ville ou
    // un lieu du monde, présenté par Wikipédia. Un par jour, pas davantage.
    const dest = surCercle(52, 3.0, 0)
    const gd = document.createElement('a-entity')
    gd.setAttribute('position', dest.position)
    gd.setAttribute('rotation', dest.rotation)
    s.appendChild(gd)
    const destination = plaque(gd, { w: 1.6, h: 1.25, dessin: 'destination', donnees: { nom: DESTINATIONS[jourLocal() % DESTINATIONS.length] }, position: '0 1.75 0' })
    const enSavoir = plaque(gd, { w: 0.9, h: 0.17, dessin: 'bouton', donnees: { texte: 'En savoir plus ↗' }, position: '0 0.95 0.05', rotation: '-20 0 0', clic: () => ouvrirDehors(destination.donnees.lien, destination.donnees.titre) })
    enSavoir.setAttribute('visible', false)
    enSavoir.dataset.clic = ''
    // Retour au Hub.
    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.7 -1.6', rotation: '-20 0 0', clic: () => allerA('hub') })

    s.addEventListener('entree-salle', () => { chargerDeparts(tableau); chargerDestination(destination, enSavoir) })
    const horloge = setInterval(() => { if (salleCourante === 'gare') maj(tableau, { heure: heureCourante() }) }, 30000)
    s.addEventListener('sortie-salle', () => clearInterval(horloge))
    return s
  }

  // Villes et lieux du monde, un par jour (titres des articles de Wikipédia en français).
  const DESTINATIONS = [
    'Morlaix', 'Lisbonne', 'Kyoto', 'Istanbul', 'Marrakech', 'Saint-Pétersbourg', 'Buenos Aires', 'Le Caire',
    'Venise', 'Québec (ville)', 'Samarcande', 'Jérusalem', 'Prague', 'Hanoï', 'Dakar', 'Cracovie', 'Carthagène des Indes',
    'Édimbourg', 'Tombouctou', 'Rome', 'Varanasi', 'Petra', 'Séville', 'Vienne (Autriche)', 'Addis-Abeba', 'Cuzco',
    'Athènes', 'Pékin', 'Mexico', 'Saint-Malo', 'Bruges', 'Zanzibar (ville)', 'Oulan-Bator', 'Reykjavik', 'Ispahan',
    'Lhassa', 'Strasbourg', 'Rio de Janeiro', 'Angkor', 'Florence', 'Dubrovnik', 'Valparaíso', 'Alexandrie', 'Tallinn',
    'Carcassonne', 'Kairouan', 'Montréal', 'Nara', 'Lyon', 'Grenade (Espagne)', 'Saint-Louis (Sénégal)', 'Bergen (Norvège)',
  ]

  DESSINS.destination = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 28, { dense: true })
    const m = 40
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.05}px ${SANS}`
    T.capitales(ctx, 'La destination du jour', m, H * 0.1)
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.085}px ${SERIF}`
    let y = paragraphe(ctx, d.titre || d.nom || '', m, H * 0.22, W - 2 * m, H * 0.095, 2)
    if (d.description) {
      ctx.fillStyle = C.doux
      ctx.font = `${H * 0.048}px ${SANS}`
      y = paragraphe(ctx, d.description, m, y + H * 0.005, W - 2 * m, H * 0.06, 2)
    }
    ctx.fillStyle = C.clair
    ctx.font = `${H * 0.052}px ${SERIF}`
    paragraphe(ctx, d.texte || d.sous || 'Chargement…', m, y + H * 0.05, W - 2 * m, H * 0.068, 9)
    if (d.texte) {
      ctx.fillStyle = C.eteint
      ctx.font = `${H * 0.038}px ${SANS}`
      ctx.fillText('Wikipédia, CC BY-SA', m, H * 0.95)
    }
  }

  async function chargerDestination(panneau, bouton) {
    if (panneau.donnees.texte) return
    const nom = panneau.donnees.nom
    try {
      const res = await fetch('https://fr.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(nom.replace(/ /g, '_')), { headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const p = await res.json()
      const lien = p.content_urls && p.content_urls.desktop && p.content_urls.desktop.page
      maj(panneau, { titre: p.title || nom, description: p.description || '', texte: p.extract || '', lien: lien || null })
      const oui = !!lien
      bouton.setAttribute('visible', oui)
      bouton.dataset.clic = oui ? '1' : ''
      rafraichirCliquables()
    } catch (e) {
      maj(panneau, { sous: 'La présentation ne répond pas pour l’instant.' })
    }
  }

  function heureCourante() {
    return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date())
  }

  async function chargerDeparts(tableau) {
    maj(tableau, { heure: heureCourante(), lignes: [], sous: 'Chargement des titres…' })
    try {
      const res = await fetch('/api/actualites', { headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const donnees = await res.json()
      const tous = (donnees.rubriques || []).flatMap((r) => r.nouvelles)
        .filter((n) => n.publie)
        .sort((a, b) => Date.parse(b.publie) - Date.parse(a.publie))
        .slice(0, 5)
      const lignes = tous.map((n) => ({
        heure: new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(n.publie)),
        titre: n.titre,
      }))
      maj(tableau, { lignes, sous: lignes.length ? '' : 'Aucun titre pour l’instant.' })
    } catch (e) {
      maj(tableau, { lignes: [], sous: 'Les titres ne répondent pas pour l’instant.' })
    }
  }

  // ---- Entraînement ----------------------------------------------------------------
  //
  // Une situation de la vie, découpée en étapes courtes. On lit une étape, on la dit
  // à voix haute, on passe à la suivante. Pas de score : une fin claire à la fin.

  DESSINS.scenario = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 32, { dense: true })
    const m = 50
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.06}px ${SANS}`
    T.capitales(ctx, d.sur || '', m, H * 0.1)
    ctx.fillStyle = C.texte
    let y = ajuste(ctx, d.titre || '', m, H * 0.13, W - 2 * m, H * 0.2, H * 0.11, H * 0.06, '600')
    if (d.texte) {
      ctx.fillStyle = C.clair
      ajuste(ctx, d.texte, m, y + H * 0.04, W - 2 * m, H * 0.96 - y - H * 0.04, H * 0.085, H * 0.045)
    }
  }

  function construireEntrainement() {
    const s = nouvelleSalle('entrainement')
    const scen = window.ENTRAINEMENT || []
    if (!scen.length) return s
    const panneau = plaque(s, { w: 2.6, h: 1.35, dessin: 'scenario', donnees: {}, position: '0 2.1 -2.6' })
    const action = plaque(s, { w: 1.3, h: 0.2, dessin: 'bouton', donnees: { texte: 'Commencer', plein: true }, position: '0 0.66 -2.35', rotation: '-20 0 0', clic: () => agir() })
    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.7 -1.6', rotation: '-20 0 0', clic: () => allerA('hub') })

    let idx = 0
    let etape = -1 // -1 : présentation ; 0..n-1 : étapes ; n : fin
    const cours = () => scen[idx]

    function montrer() {
      const c = cours()
      const n = c.etapes.length
      if (etape < 0) {
        maj(panneau, { sur: 'Entraînement', titre: c.titre, texte: c.situation + ' Tu diras chaque étape à voix haute, une à la fois.' })
        maj(action, { texte: 'Commencer', plein: true })
      } else if (etape < n) {
        maj(panneau, { sur: `Étape ${etape + 1} sur ${n} · ${c.titre}`, titre: c.etapes[etape], texte: '' })
        maj(action, { texte: etape + 1 < n ? 'Étape suivante' : 'Terminer', plein: true })
      } else {
        maj(panneau, { sur: 'Entraînement', titre: 'C’est assez pour aujourd’hui.', texte: 'Tu as répété « ' + c.titre.toLowerCase() + ' ». Garde une étape en tête pour la suite.' })
        maj(action, { texte: 'Une autre situation', plein: false })
      }
      action.setAttribute('visible', true)
      action.dataset.clic = '1'
      rafraichirCliquables()
    }

    function agir() {
      if (etape < 0) etape = 0
      else if (etape < cours().etapes.length) etape++
      else { idx = (idx + 1) % scen.length; etape = -1 }
      montrer()
    }

    s.addEventListener('entree-salle', () => { etape = -1; montrer() })
    montrer()
    return s
  }

  // ---- Patrimoine ------------------------------------------------------------------
  //
  // Une image de ce que tu possèdes, sans chiffre inventé. Tant que les données ne
  // sont pas reliées à cette salle (window.PATRIMOINE absent), on dit « non disponible ».

  DESSINS.patrimoine = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 32, { dense: true })
    const m = 40
    ctx.textAlign = 'left'
    ctx.fillStyle = C.cyan
    ctx.font = `600 ${H * 0.06}px ${SANS}`
    T.capitales(ctx, 'Patrimoine', m, H * 0.1)
    const cx = W / 2
    const cy = H * 0.45
    const r = H * 0.22
    if (!d.disponible) {
      // Un cercle pointillé, vide : la place est là, les chiffres non.
      ctx.setLineDash([12, 12]); ctx.strokeStyle = C.eteint; ctx.lineWidth = 3
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = C.doux
      ctx.textAlign = 'center'
      ctx.font = `500 ${H * 0.075}px ${SANS}`
      ctx.fillText('Non disponible', cx, H * 0.82)
      ctx.font = `${H * 0.05}px ${SANS}`
      ctx.fillStyle = C.eteint
      ctx.fillText('Les données ne sont pas encore reliées à cette salle.', cx, H * 0.9)
    }
  }

  function construirePatrimoine() {
    const s = nouvelleSalle('patrimoine')
    plaque(s, { w: 2.2, h: 1.7, dessin: 'patrimoine', donnees: { disponible: !!window.PATRIMOINE }, position: '0 2.0 -3.0' })
    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.7 -1.6', rotation: '-20 0 0', clic: () => allerA('hub') })
    return s
  }

  // ---- Salle de dessin -------------------------------------------------------------
  //
  // L'atelier BD : on dessine sur la toile avec la gâchette (dessin.js). Au-dessus de la
  // toile, les gestes de la bande dessinée : tracer les cases, poser une bulle, enregistrer
  // la planche en image. La toile reste dans ce navigateur d'une visite à l'autre.

  // ---- Import d'un fichier de l'appareil (atelier de dessin) -----------------------
  //
  // Le fichier reste sur l'appareil : on le lit dans le navigateur et on l'affiche
  // dans la salle. Rien n'est envoyé ni enregistré. Une image devient un panneau,
  // un texte devient une fiche. Le nombre de panneaux importés est limité à six.
  const IMPORTS_MAX = 6
  let nbImports = 0
  let entreeImport = null

  function ouvrirImport(salle) {
    if (!entreeImport) {
      entreeImport = document.createElement('input')
      entreeImport.type = 'file'
      entreeImport.accept = 'image/*,.txt,.md'
      entreeImport.style.display = 'none'
      document.body.appendChild(entreeImport)
    }
    entreeImport.onchange = () => {
      const f = entreeImport.files && entreeImport.files[0]
      entreeImport.value = ''
      if (f) importerFichier(salle, f)
    }
    entreeImport.click()
  }

  function importerFichier(salle, f) {
    if (nbImports >= IMPORTS_MAX) {
      avertir(salle, 'Six fichiers au plus. Retire-en un pour en ajouter.')
      return
    }
    const decalage = nbImports * 0.35
    nbImports++
    if (f.type.startsWith('image/')) {
      const url = URL.createObjectURL(f)
      const panneau = document.createElement('a-plane')
      panneau.setAttribute('class', 'cliquable')
      panneau.setAttribute('deplacable', '')
      panneau.setAttribute('width', '1.2')
      panneau.setAttribute('height', '0.9')
      panneau.setAttribute('position', `${-1.2 + decalage} 1.6 -2.6`)
      panneau.setAttribute('material', { shader: 'flat', color: '#EAF0FA', side: 'double', transparent: true })
      salle.appendChild(panneau)
      // L'image est chargée à part, puis posée comme texture du panneau.
      const img = new Image()
      img.onload = () => {
        const tex = new AFRAME.THREE.Texture(img)
        tex.colorSpace = AFRAME.THREE.SRGBColorSpace
        tex.needsUpdate = true
        const mat = panneau.getObject3D('mesh') && panneau.getObject3D('mesh').material
        if (mat) { mat.map = tex; mat.needsUpdate = true }
        URL.revokeObjectURL(url)
      }
      img.src = url
    } else {
      const lecteur = new FileReader()
      lecteur.onload = () => {
        const texte = String(lecteur.result || '').slice(0, 600)
        const fiche = plaque(salle, { w: 1.4, h: 1.0, dessin: 'texte', position: `${-1.2 + decalage} 1.6 -2.6`, donnees: { titre: f.name, texte: texte || 'Fichier vide.' } })
        fiche.classList.add('cliquable')
        fiche.setAttribute('deplacable', '')
      }
      lecteur.readAsText(f)
    }
  }

  // Une seule note, d'une ligne, entre le titre et les boutons de la BD : elle dit ce qui
  // vient de se passer (bulle posée, planche enregistrée, import refusé).
  // Une case de la boîte à outils de l'atelier : une icône dessinée au trait, son
  // nom dessous ; l'outil en main est plein (cyan).
  DESSINS.outilBD = (ctx, W, H, d) => {
    if (d.actif) rect(ctx, 4, 4, W - 8, H - 8, H * 0.18, C.cyan, null)
    else verre(ctx, 4, 4, W - 8, H - 8, H * 0.18, { accent: C.cyan })
    const encre = d.actif ? C.nuit : C.texte
    ctx.strokeStyle = encre
    ctx.fillStyle = encre
    ctx.lineWidth = W * 0.045
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const cx = W / 2
    const cy = H * 0.42
    const r = W * 0.2
    ctx.beginPath()
    switch (d.icone) {
      case 'pinceau':
        ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r * 0.3, cy + r * 0.3); ctx.stroke()
        ctx.beginPath(); ctx.ellipse(cx - r * 0.55, cy + r * 0.55, r * 0.32, r * 0.2, -Math.PI / 4, 0, Math.PI * 2); ctx.fill()
        break
      case 'gomme':
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(-Math.PI / 4)
        ctx.strokeRect(-r, -r * 0.45, r * 2, r * 0.9); ctx.fillRect(-r, -r * 0.45, r * 0.7, r * 0.9); ctx.restore()
        break
      case 'remplir':
        ctx.moveTo(cx - r, cy - r * 0.2); ctx.lineTo(cx, cy - r); ctx.lineTo(cx + r * 0.8, cy - r * 0.2); ctx.lineTo(cx - r * 0.1, cy + r * 0.7); ctx.closePath(); ctx.stroke()
        ctx.beginPath(); ctx.arc(cx + r * 0.95, cy + r * 0.55, r * 0.25, 0, Math.PI * 2); ctx.fill()
        break
      case 'ligne':
        ctx.moveTo(cx - r, cy + r); ctx.lineTo(cx + r, cy - r); ctx.stroke()
        break
      case 'rectangle':
        ctx.strokeRect(cx - r, cy - r * 0.7, r * 2, r * 1.4)
        break
      case 'ellipse':
        ctx.ellipse(cx, cy, r, r * 0.7, 0, 0, Math.PI * 2); ctx.stroke()
        break
      case 'pipette':
        ctx.moveTo(cx - r, cy + r); ctx.lineTo(cx + r * 0.4, cy - r * 0.4); ctx.stroke()
        ctx.beginPath(); ctx.arc(cx + r * 0.6, cy - r * 0.6, r * 0.38, 0, Math.PI * 2); ctx.fill()
        break
      case 'taille':
        ctx.arc(cx, cy, d.rayon * W, 0, Math.PI * 2); ctx.fill()
        break
      case 'correction':
        // Un trait tremblé qui devient une ligne droite.
        ctx.moveTo(cx - r, cy + r * 0.2)
        for (let i = 1; i <= 6; i++) ctx.lineTo(cx - r + (i * r) / 6, cy + r * 0.2 + (i % 2 ? -1 : 1) * r * 0.18)
        ctx.stroke()
        ctx.beginPath(); ctx.moveTo(cx + r * 0.1, cy - r * 0.35); ctx.lineTo(cx + r, cy - r * 0.35); ctx.stroke()
        break
      case 'plume': {
        // Un trait plein, effilé aux deux bouts.
        ctx.moveTo(cx - r, cy + r * 0.5)
        ctx.quadraticCurveTo(cx, cy - r * 1.1, cx + r, cy + r * 0.1)
        ctx.quadraticCurveTo(cx, cy - r * 0.5, cx - r, cy + r * 0.5)
        ctx.fill()
        break
      }
      case 'crayon':
        ctx.save(); ctx.lineWidth = W * 0.02
        for (let i = 0; i < 3; i++) {
          ctx.beginPath(); ctx.moveTo(cx - r, cy + r * 0.4 + i * 2); ctx.quadraticCurveTo(cx, cy - r * 0.6 + i * 2, cx + r, cy + i * 2); ctx.stroke()
        }
        ctx.restore()
        break
      case 'feutre':
        ctx.save(); ctx.lineWidth = W * 0.1; ctx.globalAlpha = 0.8
        ctx.moveTo(cx - r, cy + r * 0.4); ctx.quadraticCurveTo(cx, cy - r * 0.6, cx + r, cy); ctx.stroke()
        ctx.restore()
        break
      case 'aero': {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.1)
        g.addColorStop(0, encre); g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.save(); ctx.globalAlpha = 0.85; ctx.fillStyle = g
        ctx.arc(cx, cy, r * 1.1, 0, Math.PI * 2); ctx.fill(); ctx.restore()
        break
      }
      case 'symetrie':
        // Deux demi-cœurs de part et d'autre d'un axe.
        ctx.save(); ctx.setLineDash([W * 0.04, W * 0.04]); ctx.lineWidth = W * 0.02
        ctx.moveTo(cx, cy - r * 1.1); ctx.lineTo(cx, cy + r * 1.1); ctx.stroke(); ctx.restore()
        ctx.beginPath()
        ctx.moveTo(cx - r * 0.2, cy - r * 0.6); ctx.lineTo(cx - r, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.6)
        ctx.moveTo(cx + r * 0.2, cy - r * 0.6); ctx.lineTo(cx + r, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.6)
        ctx.stroke()
        break
      case 'lissage':
        // Une vague douce.
        ctx.moveTo(cx - r, cy)
        ctx.bezierCurveTo(cx - r * 0.5, cy - r * 0.9, cx + r * 0.5, cy + r * 0.9, cx + r, cy)
        ctx.stroke()
        break
      case 'annuler':
      case 'refaire': {
        const sens = d.icone === 'annuler' ? 1 : -1
        ctx.arc(cx, cy + r * 0.2, r * 0.75, sens < 0 ? Math.PI * 1.9 : Math.PI * 1.1, sens < 0 ? Math.PI * 1.1 : Math.PI * 1.9, sens < 0)
        ctx.stroke()
        const px = cx - sens * r * 0.75 * Math.cos(Math.PI * 0.1)
        const py = cy + r * 0.2 - r * 0.75 * Math.sin(Math.PI * 0.1)
        ctx.beginPath(); ctx.moveTo(px - sens * r * 0.35, py - r * 0.05); ctx.lineTo(px, py + r * 0.35); ctx.lineTo(px + sens * r * 0.25, py - r * 0.25); ctx.fill()
        break
      }
    }
    ctx.textAlign = 'center'
    ctx.fillStyle = encre
    ctx.font = `500 ${H * 0.17}px ${SANS}`
    ctx.fillText(d.nom || '', W / 2, H * 0.88)
  }

  DESSINS.note = (ctx, W, H, d) => {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = C.or
    // Une seule ligne : la police rétrécit si le message est long.
    let taille = H * 0.46
    ctx.font = `${taille}px ${SANS}`
    const largeur = ctx.measureText(d.texte || '').width
    if (largeur > W * 0.96) { taille *= (W * 0.96) / largeur; ctx.font = `${taille}px ${SANS}` }
    ctx.fillText(d.texte || '', W / 2, H / 2)
  }
  // Clavier du casque (atelier BD) : AZERTY, en capitales, pour le texte des bulles.
  // Les touches sont des rectangles en fractions de la plaque ; le même calcul sert
  // à les dessiner et à savoir laquelle le rayon a touchée.
  const RANGS_CLAVIER = [
    'AZERTYUIOP'.split(''),
    'QSDFGHJKLM'.split(''),
    'WXCVBNÉÈÀÇ'.split(''),
    ["'", ',', '.', '?', '!', '-', '…', '⌫'],
    ['Fermer', ' '],
  ]
  function touchesClavier() {
    const t = []
    const haut = 0.2
    const hRang = (1 - haut - 0.03) / RANGS_CLAVIER.length
    RANGS_CLAVIER.forEach((rang, r) => {
      const y = haut + r * hRang
      if (r === 4) {
        t.push({ k: 'Fermer', x: 0.03, y, w: 0.22, h: hRang * 0.86 })
        t.push({ k: ' ', x: 0.28, y, w: 0.69, h: hRang * 0.86 })
        return
      }
      const w = 0.94 / 10
      const x0 = 0.03 + (10 - rang.length) * w / 2
      rang.forEach((k, i) => t.push({ k, x: x0 + i * w, y, w: w * 0.9, h: hRang * 0.86 }))
    })
    return t
  }
  DESSINS.clavier = (ctx, W, H, d) => {
    verre(ctx, 2, 2, W - 4, H - 4, H * 0.05, { accent: C.or })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.font = `600 ${H * 0.09}px ${SANS}`
    ctx.fillStyle = d.texte ? C.texte : C.doux
    const ligne = d.texte ? d.texte + '▏' : 'Tape ta réplique, puis vise la bulle et appuie.'
    let aff = ligne
    while (ctx.measureText(aff).width > W * 0.92 && aff.length > 4) aff = '…' + aff.slice(2)
    ctx.fillText(aff, W * 0.04, H * 0.1)
    ctx.textAlign = 'center'
    touchesClavier().forEach((t) => {
      rect(ctx, t.x * W, t.y * H, t.w * W, t.h * H, H * 0.025, 'rgba(234,240,250,0.08)', 'rgba(79,209,255,0.35)')
      ctx.fillStyle = t.k === 'Fermer' ? C.doux : C.texte
      ctx.font = `500 ${H * (t.k.length > 1 ? 0.06 : 0.075)}px ${SANS}`
      ctx.fillText(t.k === ' ' ? 'espace' : t.k, (t.x + t.w / 2) * W, (t.y + t.h / 2) * H + 1)
    })
  }
  // La touche visée : par le point du clic, ou à défaut par le rayon d'une manette.
  function toucheVisee(el, ev) {
    let uv = ev && ev.detail && ev.detail.intersection && ev.detail.intersection.uv
    if (!uv) {
      document.querySelectorAll('[laser-controls]').forEach((m) => {
        const r = m.components.raycaster
        const i = r && r.getIntersection && r.getIntersection(el)
        if (!uv && i && i.uv) uv = i.uv
      })
    }
    if (!uv) return null
    const x = uv.x
    const y = 1 - uv.y
    const t = touchesClavier().find((k) => x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h)
    return t ? t.k : null
  }

  // Le carnet de l'atelier : la leçon, ce qu'elle explique, et l'exercice à faire.
  DESSINS.lecon = (ctx, W, H, d) => {
    verre(ctx, 2, 2, W - 4, H - 4, H * 0.04, { accent: C.or })
    const m = W * 0.07
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.045}px ${SANS}`
    ctx.fillText('CARNET DE L’ATELIER', m, H * 0.1)
    ctx.fillStyle = C.texte
    ctx.font = `300 ${H * 0.085}px ${SERIF}`
    ctx.fillText(d.t || '', m, H * 0.21)
    ctx.fillStyle = C.clair
    ctx.font = `${H * 0.05}px ${SANS}`
    const y = paragraphe(ctx, d.l || '', m, H * 0.31, W - 2 * m, H * 0.068, 6)
    ctx.fillStyle = C.cyan
    ctx.font = `600 ${H * 0.045}px ${SANS}`
    ctx.fillText('ESSAIE', m, y + H * 0.05)
    ctx.fillStyle = C.texte
    ctx.font = `${H * 0.05}px ${SANS}`
    paragraphe(ctx, d.e || '', m, y + H * 0.13, W - 2 * m, H * 0.068, 4)
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.038}px ${SANS}`
    ctx.fillText('Appuie pour une autre leçon.', m, H * 0.94)
  }

  let note = null
  function avertir(salle, texte) {
    if (!note) note = plaque(salle, { w: 2.6, h: 0.16, dessin: 'note', position: '0 2.86 -2.55', donnees: { texte: '' } })
    maj(note, { texte })
  }

  function construireDessin() {
    const s = nouvelleSalle('dessin')
    plaque(s, { w: 2.6, h: 0.8, dessin: 'texte', position: '0 3.6 -3.4', donnees: { titre: 'Atelier BD', texte: 'Trace les cases, dessine, pose une bulle, puis emporte ta planche. Une leçon t’attend à ta gauche.' } })
    // La toile 2D au centre : rien devant elle. La palette est à droite.
    window.DESSIN.toile(s)
    window.DESSIN.palette(s)
    window.DESSIN.planche(s)

    // Au-dessus de la toile : les gestes de la BD, dans l'ordre où on les fait.
    // Les libellés restent courts ; ce qui vient de se passer s'écrit dans la note.
    const H = (x) => `${x} 2.62 -2.55`
    const B = { w: 0.56, h: 0.22, dessin: 'bouton' }
    const NOMS_BULLES = { parole: 'Parole', 'pensée': 'Pensée', cri: 'Cri' }
    plaque(s, { ...B, donnees: { texte: 'Cases' }, position: H(-1.24), clic: () => avertir(s, 'Cases : ' + window.DESSIN.casesSuivantes() + '. Appuie encore pour un autre découpage.') })
    const bulle = plaque(s, { ...B, donnees: { texte: 'Bulle' }, position: H(-0.62), clic: () => {
      const b = window.DESSIN.bulleSuivante()
      maj(bulle, { texte: NOMS_BULLES[b] || 'Bulle', plein: b !== 'non' })
      avertir(s, b === 'non' ? '' : 'Bulle « ' + NOMS_BULLES[b] + ' » : vise la toile et appuie. Appuie encore sur le bouton pour une autre forme.')
    } })
    window.DESSIN.surBullePosee = () => {
      maj(bulle, { texte: 'Bulle', plein: false })
      avertir(s, 'Bulle posée. L’encre passe au noir : écris dedans, ou utilise Texte sur ordinateur.')
    }
    // Le clavier du casque : posé bas, comme sur un pupitre, le temps d'écrire une réplique.
    const clavier = plaque(s, { w: 1.5, h: 0.62, dessin: 'clavier', donnees: { texte: '' }, position: '0 0.82 -1.65', rotation: '-40 0 0', clic: (ev) => {
      const k = toucheVisee(clavier, ev)
      if (!k) return
      if (k === 'Fermer') { window.DESSIN.fermerTexte(); return }
      maj(clavier, { texte: window.DESSIN.taper(k) })
    } })
    const montrerClavier = (oui) => {
      clavier.setAttribute('visible', oui)
      clavier.dataset.clic = oui ? '1' : '0'
      rafraichirCliquables()
    }
    montrerClavier(false)
    window.DESSIN.surTexteFini = () => { maj(clavier, { texte: '' }); montrerClavier(false) }
    plaque(s, { ...B, donnees: { texte: 'Texte' }, position: H(0), clic: () => {
      if (window.DESSIN.texte() === 'casque') {
        maj(clavier, { texte: window.DESSIN.texteTape() })
        montrerClavier(true)
        avertir(s, 'Tape ta réplique sur le clavier, puis vise la bulle et appuie.')
      } else {
        avertir(s, 'Tape ton texte en haut de l’écran, puis clique dans la bulle.')
      }
    } })
    // La boîte à outils, à gauche de la toile : un bouton par outil, comme dans
    // les logiciels de dessin. L'outil en main est plein.
    const OUTILS_BD = [
      { id: 'pinceau', nom: 'Pinceau', aide: '' },
      { id: 'gomme', nom: 'Gomme', aide: 'Gomme : elle peint la couleur du fond. Prends une couleur pour revenir au pinceau.' },
      { id: 'remplir', nom: 'Remplir', aide: 'Remplir : vise une zone fermée (une case, un vêtement) et appuie. La couleur vient de la palette.' },
      { id: 'pipette', nom: 'Pipette', aide: 'Pipette : vise une couleur sur la toile et appuie. Le pinceau la prend.' },
      { id: 'ligne', nom: 'Ligne', aide: 'Ligne : appuie au départ, tiens la gâchette, relâche à l’arrivée.' },
      { id: 'rectangle', nom: 'Rectangle', aide: 'Rectangle : appuie sur un coin, tiens, relâche sur le coin opposé.' },
      { id: 'ellipse', nom: 'Ellipse', aide: 'Ellipse : appuie sur un coin, tiens, relâche sur le coin opposé.' },
    ]
    const TAILLES_BD = [{ nom: 'Fin', rayon: 0.05 }, { nom: 'Moyen', rayon: 0.1 }, { nom: 'Gros', rayon: 0.16 }]
    const T_OUTIL = 0.17
    const PAS_OUTIL = 0.19
    const caseOutil = (col, rang) => `${-1.55 + col * PAS_OUTIL} ${2.3 - rang * PAS_OUTIL} -2.56`
    const casesOutils = OUTILS_BD.map((o, i) => plaque(s, {
      w: T_OUTIL, h: T_OUTIL, dessin: 'outilBD', donnees: { icone: o.id, nom: o.nom, actif: o.id === 'pinceau' },
      position: caseOutil(i % 2, Math.floor(i / 2)),
      clic: () => { window.DESSIN.choisirOutil(o.id); avertir(s, o.aide) },
    }))
    const rangTailles = Math.ceil(OUTILS_BD.length / 2) + 0.3
    const casesTailles = TAILLES_BD.map((t, i) => plaque(s, {
      w: T_OUTIL, h: T_OUTIL, dessin: 'outilBD', donnees: { icone: 'taille', rayon: t.rayon, nom: t.nom, actif: i === window.DESSIN.taille() },
      position: caseOutil(i % 2, rangTailles + Math.floor(i / 2)),
      clic: () => { window.DESSIN.choisirTaille(i); window.DESSIN.surEtat() },
    }))
    // La correction automatique des traits : une droite, un cercle, un rectangle
    // tracés à main levée deviennent nets.
    const correction = plaque(s, {
      w: T_OUTIL, h: T_OUTIL, dessin: 'outilBD', donnees: { icone: 'correction', nom: 'Corriger', actif: window.DESSIN.correctionActive() },
      position: caseOutil(1, rangTailles + 1),
      clic: () => {
        const oui = window.DESSIN.correction()
        maj(correction, { actif: oui })
        avertir(s, oui ? 'Correction : une droite, un cercle, un rectangle ou un triangle tracés à main levée deviennent nets.' : 'Correction arrêtée : tes traits restent tels que tu les traces.')
      },
    })
    // À droite de la toile, l'autre moitié de la boîte : les pinceaux, puis les aides
    // (symétrie, lissage), puis annuler et refaire.
    const PINCEAUX_BD = [
      { id: 'plume', nom: 'Plume', aide: 'Plume : épaisse au milieu, fine aux deux bouts, comme à l’encre.' },
      { id: 'crayon', nom: 'Crayon', aide: 'Crayon : un trait fin avec du grain, pour esquisser.' },
      { id: 'feutre', nom: 'Feutre', aide: 'Feutre : un trait régulier, un peu transparent. Repasse pour foncer.' },
      { id: 'aero', nom: 'Aérographe', aide: 'Aérographe : un nuage doux, pour les ombres et le ciel. Repasse pour foncer.' },
    ]
    const caseDroite = (col, rang) => `${1.36 + col * PAS_OUTIL} ${2.3 - rang * PAS_OUTIL} -2.56`
    const casesPinceaux = PINCEAUX_BD.map((o, i) => plaque(s, {
      w: T_OUTIL, h: T_OUTIL, dessin: 'outilBD', donnees: { icone: o.id, nom: o.nom, actif: o.id === window.DESSIN.pinceau() },
      position: caseDroite(i % 2, Math.floor(i / 2)),
      clic: () => { window.DESSIN.choisirPinceau(o.id); avertir(s, o.aide) },
    }))
    const symetrie = plaque(s, {
      w: T_OUTIL, h: T_OUTIL, dessin: 'outilBD', donnees: { icone: 'symetrie', nom: 'Symétrie', actif: window.DESSIN.symetrieActive() },
      position: caseDroite(0, 2.8),
      clic: () => {
        const oui = window.DESSIN.symetrie()
        maj(symetrie, { actif: oui })
        avertir(s, oui ? 'Symétrie : ce que tu traces d’un côté du fil se trace aussi de l’autre. Pratique pour un visage.' : 'Symétrie arrêtée.')
      },
    })
    const lissage = plaque(s, {
      w: T_OUTIL, h: T_OUTIL, dessin: 'outilBD', donnees: { icone: 'lissage', nom: 'Lisser', actif: window.DESSIN.lissageActive() },
      position: caseDroite(1, 2.8),
      clic: () => {
        const oui = window.DESSIN.lissage()
        maj(lissage, { actif: oui })
        avertir(s, oui ? 'Lissage : le trait suit ta main avec un peu de retard, et les tremblements disparaissent. Va doucement.' : 'Lissage arrêté : le trait suit ta main tout de suite.')
      },
    })
    plaque(s, {
      w: T_OUTIL, h: T_OUTIL, dessin: 'outilBD', donnees: { icone: 'annuler', nom: 'Annuler' },
      position: caseDroite(0, 4.0),
      clic: () => window.DESSIN.annuler(),
    })
    plaque(s, {
      w: T_OUTIL, h: T_OUTIL, dessin: 'outilBD', donnees: { icone: 'refaire', nom: 'Refaire' },
      position: caseDroite(1, 4.0),
      clic: () => { if (!window.DESSIN.refaire()) avertir(s, 'Rien à refaire : Refaire rend ce que tu viens d’annuler sur la toile.') },
    })
    window.DESSIN.surEtat = () => {
      const o = window.DESSIN.outil()
      casesOutils.forEach((el, i) => maj(el, { actif: OUTILS_BD[i].id === o }))
      casesPinceaux.forEach((el, i) => maj(el, { actif: o === 'pinceau' && PINCEAUX_BD[i].id === window.DESSIN.pinceau() }))
      maj(symetrie, { actif: window.DESSIN.symetrieActive() })
      maj(lissage, { actif: window.DESSIN.lissageActive() })
      casesTailles.forEach((el, i) => maj(el, { actif: i === window.DESSIN.taille() }))
      maj(pinceau, { texte: 'Pinceau : ' + ['fin', 'moyen', 'gros'][window.DESSIN.taille()] })
    }
    plaque(s, { ...B, donnees: { texte: '↓ Emporter', plein: true }, position: H(1.24), clic: () => {
      window.DESSIN.enregistrerPlanche().then((n) => avertir(s, n > 1
        ? `Ton histoire (${n} planches) est dans tes téléchargements. C’est assez pour aujourd’hui.`
        : n === 1 ? 'Planche enregistrée dans tes téléchargements. C’est assez pour aujourd’hui.'
          : 'La planche n’a pas pu être enregistrée sur cet appareil.'))
    } })

    // À gauche, tourné vers la personne : le carnet, une leçon par jour (la suivante d'un appui).
    const lecons = window.LECONS_BD || []
    if (lecons.length) {
      const maintenant = new Date()
      let k = Math.floor((maintenant.getTime() - maintenant.getTimezoneOffset() * 60000) / 86400000) % lecons.length
      const carnet = plaque(s, { w: 1.6, h: 1.6, dessin: 'lecon', donnees: lecons[k], position: '-2.5 1.75 -0.9', rotation: '0 70 0', clic: () => {
        k = (k + 1) % lecons.length
        maj(carnet, lecons[k])
      } })
    }

    // Colonne de gauche : les outils de la toile.
    const G = (y) => `-2.2 ${y} -2.25`
    const rotG = '0 30 0'
    plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Annuler' }, position: G(2.25), rotation: rotG, clic: () => window.DESSIN.annuler() })
    const pinceau = plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: 'Pinceau : fin' }, position: G(1.93), rotation: rotG, clic: () => { maj(pinceau, { texte: 'Pinceau : ' + window.DESSIN.tailleSuivante() }); window.DESSIN.surEtat() } })
    const fond = plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: 'Fond : sombre' }, position: G(1.61), rotation: rotG, clic: () => maj(fond, { texte: 'Fond : ' + window.DESSIN.basculerFond() }) })
    plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: 'Effacer la toile' }, position: G(1.29), rotation: rotG, clic: () => window.DESSIN.effacerToile() })
    const importer = () => ouvrirImport(s)
    plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: 'Importer' }, position: G(0.97), rotation: rotG, clic: importer })
    plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: 'Saisir un mot' }, position: G(0.65), rotation: rotG, clic: () => { if (window.DESSIN.saisirMot() === 'casque') avertir(s, 'Le mot se tape sur ordinateur. Sur casque, pas encore de clavier.') } })

    // Colonne de droite, sous la palette : le dessin dans l'air (option), par couches.
    const D = (y) => `2.15 ${y} -2.4`
    const rotD = '0 -30 0'
    const air = plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: 'Air : non' }, position: D(1.62), rotation: rotD, clic: () => maj(air, { texte: 'Air : ' + (window.DESSIN.airActif() ? 'oui' : 'non') }) })
    const couleur = plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: 'Couleur' }, position: D(1.3), rotation: rotD, clic: () => { window.DESSIN.couleurSuivante(); maj(couleur, { texte: 'Couleur ' + (window.DESSIN.COULEURS.indexOf(window.DESSIN.couleur) + 1) }) } })
    const calque = plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: 'Calque : Décor' }, position: D(0.98), rotation: rotD, clic: () => { const c = window.DESSIN.calqueSuivant(); maj(calque, { texte: 'Calque : ' + c.nom }); maj(voir, { texte: c.visible ? 'Cacher' : 'Montrer' }) } })
    const voir = plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: 'Cacher' }, position: D(0.66), rotation: rotD, clic: () => { const c = window.DESSIN.basculerVisible(); maj(voir, { texte: c.visible ? 'Cacher' : 'Montrer' }) } })
    plaque(s, { w: 1.1, h: 0.24, dessin: 'bouton', donnees: { texte: 'Effacer le calque' }, position: D(0.34), rotation: rotD, clic: () => window.DESSIN.effacer() })

    // Sous la toile : les planches de l'histoire, puis l'atelier de police.
    const bas = (x) => `${x} 0.62 -2.3`
    const rotBas = '-20 0 0'
    const libellePage = (n) => `${n} / ${window.DESSIN.PLANCHES_MAX}`
    const numero = plaque(s, { w: 0.58, h: 0.24, dessin: 'bouton', donnees: { texte: libellePage(window.DESSIN.page(0)) }, position: bas(-0.66), rotation: rotBas })
    const tourner = (sens) => maj(numero, { texte: libellePage(window.DESSIN.page(sens)) })
    plaque(s, { w: 0.26, h: 0.24, dessin: 'bouton', donnees: { texte: '◀' }, position: bas(-1.1), rotation: rotBas, clic: () => tourner(-1) })
    plaque(s, { w: 0.26, h: 0.24, dessin: 'bouton', donnees: { texte: '▶' }, position: bas(-0.22), rotation: rotBas, clic: () => tourner(1) })
    const police = plaque(s, { w: 0.52, h: 0.24, dessin: 'bouton', donnees: { texte: 'Police' }, position: bas(0.3), rotation: rotBas, clic: () => {
      const t = window.DESSIN.policeSuivante()
      maj(police, { texte: t === 'Police : arrêt' ? 'Police' : t })
      if (t !== 'Police : arrêt') avertir(s, 'Dessine la lettre sur la planche. Ton écriture servira au texte des bulles.')
    } })
    plaque(s, { w: 0.52, h: 0.24, dessin: 'bouton', donnees: { texte: 'Aperçu' }, position: bas(0.86), rotation: rotBas, clic: () => window.DESSIN.apercu() })

    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.5 -1.5', rotation: '-20 0 0', clic: () => allerA('hub') })
    // Les deux manettes savent tracer, et on retrouve les traits de la dernière visite.
    document.querySelectorAll('[laser-controls]').forEach((m) => m.setAttribute('trait-manette', ''))
    window.DESSIN.restaurer()
    return s
  }

  // ---- Salle test ------------------------------------------------------------------

  // ---- Silence -------------------------------------------------------------------
  //
  // Une sphère qui respire, et une minute sans rien à faire, avec un compte à rebours
  // discret. Rien n'est enregistré.

  function construireSilence() {
    const s = nouvelleSalle('silence')
    s.innerHTML = `
      <a-sphere radius="0.5" position="0 1.95 -3.5" segments-width="48" segments-height="24"
        material="color: ${V.sphere}; emissive: ${V.sphereLueur}; emissiveIntensity: 0.3; roughness: 0.4"
        animation="property: scale; from: 0.8 0.8 0.8; to: 1.25 1.25 1.25; dir: alternate; loop: true; dur: 9000; easing: easeInOutSine"></a-sphere>
    `
    const titre = plaque(s, { w: 2.4, h: 0.9, dessin: 'texte', position: '0 2.85 -3.2', donnees: { titre: 'Silence', texte: 'Rien à faire. Laisse la sphère respirer.' } })
    let horloge = null
    let fin = 0
    const arreter = () => { if (horloge) clearInterval(horloge); horloge = null }
    const tic = () => {
      const reste = Math.max(0, Math.ceil((fin - Date.now()) / 1000))
      if (reste === 0) {
        arreter()
        maj(titre, { titre: 'Silence', texte: 'Fin de la minute. Rien à noter.' })
        maj(minuteur, { texte: 'Une minute' })
      } else {
        maj(titre, { titre: 'Silence', texte: `Encore ${reste} s. Rien à faire.` })
      }
    }
    const minuteur = plaque(s, {
      w: 1.6, h: 0.5, dessin: 'bouton', position: '0 0.95 -2.6', rotation: '-25 0 0',
      donnees: { texte: 'Une minute' },
      clic: () => {
        // Pendant la minute, le même bouton l'arrête : on peut toujours sortir.
        if (horloge) {
          arreter()
          maj(minuteur, { texte: 'Une minute' })
          maj(titre, { titre: 'Silence', texte: 'Arrêté. Tu peux reprendre quand tu veux.' })
          return
        }
        fin = Date.now() + 60000
        maj(minuteur, { texte: 'Arrêter' })
        tic()
        horloge = setInterval(tic, 1000)
      },
    })
    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.7 -1.6', rotation: '-20 0 0', clic: () => allerA('hub') })
    s.addEventListener('sortie-salle', () => {
      arreter()
      maj(minuteur, { texte: 'Une minute' })
      maj(titre, { titre: 'Silence', texte: 'Rien à faire. Laisse la sphère respirer.' })
    })
    return s
  }

  // ---- Les 7 domaines ------------------------------------------------------------
  //
  // Une roue de la vie : pour chaque domaine, l'importance qu'on lui donne et la
  // satisfaction du moment (1 à 5). Pas de note globale : ce qui compte, c'est l'écart,
  // un domaine important et peu nourri. Les notes restent dans ce navigateur ; si le
  // stockage ne se lit pas, on les garde en mémoire sans rien écraser.

  const CLE_DOMAINES = 'horizon-ouvert.domaines.v1'
  const DOMAINES = [
    { nom: 'Santé', q: 'Qu’est-ce qui prend soin de mon corps cette semaine ?' },
    { nom: 'Relations', q: 'Qui ai-je envie de rejoindre, et qui ai-je oublié ?' },
    { nom: 'Finances', q: 'Mon argent sert-il ce qui compte pour moi ?' },
    { nom: 'Temps', q: 'Où est passé mon temps, et que voudrais-je lui donner ?' },
    { nom: 'Responsabilités', q: 'Quel engagement ai-je pris que je veux tenir ?' },
    { nom: 'Croissance', q: 'Qu’est-ce que j’apprends en ce moment ?' },
    { nom: 'Vie spirituelle', q: 'Qu’est-ce qui donne du sens à mes journées ?' },
  ]
  let memoireDomaines = null

  function lireDomaines() {
    try {
      const d = JSON.parse(localStorage.getItem(CLE_DOMAINES) || 'null')
      memoireDomaines = null
      return { lisible: true, notes: d && typeof d === 'object' ? d : {} }
    } catch (e) {
      if (!memoireDomaines) memoireDomaines = {}
      return { lisible: false, notes: memoireDomaines }
    }
  }

  function noterDomaine(nom, cle, valeur) {
    const etat = lireDomaines()
    etat.notes[nom] = Object.assign({}, etat.notes[nom], { [cle]: valeur })
    if (etat.lisible) {
      try { localStorage.setItem(CLE_DOMAINES, JSON.stringify(etat.notes)) } catch (e) { /* rien à faire */ }
    }
    return etat.notes
  }

  // Ce que l'écart éclaire : un domaine important et peu nourri.
  function indiceDomaine(n) {
    if (!n || !n.imp || !n.sat) return 'Donne l’importance et la satisfaction, de 1 à 5.'
    if (n.imp >= 4 && n.sat <= 2) return 'Important pour toi, et peu nourri : un petit pas ici ?'
    if (n.imp <= 2 && n.sat >= 4) return 'Bien nourri, mais moins important : de l’énergie à redistribuer ?'
    if (n.imp >= 4 && n.sat >= 4) return 'Important et bien nourri : à garder.'
    return 'Rien d’urgent ici pour l’instant.'
  }

  DESSINS.roue = (ctx, W, H, d) => {
    const n = DOMAINES.length
    const cx = W / 2
    const cy = H / 2
    const R = Math.min(W, H) * 0.31
    const pt = (i, v) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n
      return [cx + Math.cos(a) * R * v / 5, cy + Math.sin(a) * R * v / 5]
    }
    ctx.fillStyle = 'rgba(14,20,40,0.82)'
    ctx.beginPath(); ctx.arc(cx, cy, Math.min(W, H) / 2 - 4, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = 'rgba(234,240,250,0.16)'; ctx.lineWidth = 2; ctx.stroke()
    ctx.strokeStyle = 'rgba(154,166,189,0.22)'; ctx.lineWidth = 2
    for (let v = 1; v <= 5; v++) {
      ctx.beginPath()
      for (let i = 0; i < n; i++) { const [x, y] = pt(i, v); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y) }
      ctx.closePath(); ctx.stroke()
    }
    for (let i = 0; i < n; i++) { const [x, y] = pt(i, 5); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke() }
    const notes = d.notes || {}
    const trace = (cle, remplir) => {
      if (!DOMAINES.some((m) => notes[m.nom] && notes[m.nom][cle])) return
      ctx.beginPath()
      DOMAINES.forEach((m, i) => { const [x, y] = pt(i, (notes[m.nom] && notes[m.nom][cle]) || 0); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y) })
      ctx.closePath()
      if (remplir) { ctx.fillStyle = T.alpha(C.or, 0.18); ctx.fill() }
      ctx.stroke()
    }
    ctx.setLineDash([16, 12]); ctx.strokeStyle = C.doux; ctx.lineWidth = 3; trace('imp', false)
    ctx.setLineDash([]); ctx.strokeStyle = C.or; ctx.lineWidth = 4; trace('sat', true)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    DOMAINES.forEach((m, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n
      ctx.fillStyle = i === d.sel ? C.or : C.texte
      ctx.font = `${i === d.sel ? '700' : '500'} ${H * 0.052}px ${SANS}`
      ctx.fillText(m.nom, cx + Math.cos(a) * R * 1.2, cy + Math.sin(a) * R * 1.2)
    })
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.04}px ${SANS}`
    ctx.fillText('- - importance     ▬ satisfaction', cx, H - 26)
  }

  DESSINS.fiche = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 28)
    const m = 28
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.115}px ${SERIF}`
    ctx.fillText(d.nom, m, H * 0.17)
    ctx.fillStyle = C.texte
    ctx.font = `${H * 0.075}px ${SERIF}`
    const y = paragraphe(ctx, d.q, m, H * 0.3, W - 2 * m, H * 0.09, 3)
    ctx.fillStyle = C.doux
    ctx.font = `${H * 0.065}px ${SANS}`
    paragraphe(ctx, d.indice, m, y + H * 0.04, W - 2 * m, H * 0.08, 3)
  }

  function construireDomaines() {
    const s = nouvelleSalle('domaines')
    let sel = 0
    const notes0 = lireDomaines().notes
    const roue = plaque(s, { w: 2.3, h: 2.3, dessin: 'roue', position: '0 2.3 -3.4', donnees: { notes: notes0, sel } })

    // Fiche du domaine choisi, à droite, avec ses deux rangées de notes.
    const { position: pf, rotation: rf } = surCercle(40, 3.4, 0)
    const g = document.createElement('a-entity')
    g.setAttribute('position', `${pf.x} 2.2 ${pf.z}`)
    g.setAttribute('rotation', `0 ${rf.y} 0`)
    s.appendChild(g)
    const fiche = plaque(g, { w: 1.7, h: 1.1, dessin: 'fiche', position: '0 0.5 0', donnees: { nom: DOMAINES[0].nom, q: DOMAINES[0].q, indice: '' } })
    const rangees = [
      { cle: 'imp', titre: 'Importance', y: -0.22 },
      { cle: 'sat', titre: 'Satisfaction', y: -0.78 },
    ]
    const boutonsNote = []
    rangees.forEach((r) => {
      plaque(g, { w: 1.7, h: 0.16, dessin: 'entete', position: `0 ${r.y} 0`, donnees: { texte: r.titre } })
      for (let v = 1; v <= 5; v++) {
        const el = plaque(g, {
          w: 0.26, h: 0.26, dessin: 'bouton', position: `${-0.64 + (v - 1) * 0.32} ${r.y - 0.24} 0`,
          donnees: { texte: String(v), plein: false },
          clic: () => { rafraichir(noterDomaine(DOMAINES[sel].nom, r.cle, v)) },
        })
        boutonsNote.push({ el, cle: r.cle, v })
      }
    })

    // Les sept domaines, en arc devant soi.
    const boutonsDomaine = DOMAINES.map((d, i) => {
      const { position, rotation } = surCercle((i - 3) * 16, 3.6, 0)
      return plaque(s, {
        w: 0.95, h: 0.28, dessin: 'bouton', position: `${position.x} 0.95 ${position.z}`, rotation: `0 ${rotation.y} 0`,
        donnees: { texte: d.nom, plein: i === 0 },
        clic: () => { sel = i; rafraichir(lireDomaines().notes) },
      })
    })

    function rafraichir(notes) {
      const d = DOMAINES[sel]
      const n = notes[d.nom]
      boutonsDomaine.forEach((el, i) => maj(el, { plein: i === sel }))
      boutonsNote.forEach((b) => maj(b.el, { plein: !!n && n[b.cle] === b.v }))
      maj(fiche, { nom: d.nom, q: d.q, indice: indiceDomaine(n) })
      maj(roue, { notes, sel })
    }

    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.7 -1.6', rotation: '-20 0 0', clic: () => allerA('hub') })
    s.addEventListener('entree-salle', () => rafraichir(lireDomaines().notes))
    return s
  }

  // ---- Le Cap --------------------------------------------------------------------
  //
  // Un promontoire au bord du ciel, pour se remettre d'aplomb. Une question à la fois.

  const QUESTIONS_CAP = [
    'Quelle est la prochaine étape ?',
    'Qu’est-ce que je laisse passer en ce moment ?',
    'Qu’est-ce qui compte vraiment cette semaine ?',
    'De quoi ai-je besoin pour tenir le cap ?',
  ]

  function construireCap() {
    const s = nouvelleSalle('cap')
    s.innerHTML = `
      <a-cylinder position="0 -0.4 -4" radius="3.2" height="0.8" segments-radial="24" color="${V.rocher}" roughness="0.95"></a-cylinder>
      <a-cylinder position="-3 2 -7" radius="0.03" height="4" color="${V.mat}"></a-cylinder>
    `
    plaque(s, { w: 3.0, h: 1.2, dessin: 'texte', position: '0 2.8 -3.2', donnees: { titre: 'Le Cap', texte: 'Voir clairement. Discerner sereinement. Garder le cap.' } })
    let k = 0
    const question = plaque(s, { w: 2.6, h: 0.9, dessin: 'texte', position: '0 1.6 -3.2', donnees: { titre: 'Question', texte: QUESTIONS_CAP[0] } })
    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: 'Autre question' }, position: '-0.7 0.7 -1.6', rotation: '-20 0 0', clic: () => {
      k = (k + 1) % QUESTIONS_CAP.length
      maj(question, { titre: 'Question', texte: QUESTIONS_CAP[k] })
    } })
    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0.7 0.7 -1.6', rotation: '-20 0 0', clic: () => allerA('hub') })
    return s
  }

  // ---- Observatoire --------------------------------------------------------------
  //
  // Des fenêtres sur le monde en direct. Devant : la Terre maintenant (direct.js)
  // et quatre vues en direct, des images publiques que la source renouvelle
  // toutes les quelques minutes, relayées par /api/vue et peintes dans la scène :
  // on les regarde sans quitter le casque. Sur les côtés : des flux vidéo, qui
  // ne se projettent pas ici et s'ouvrent à côté.

  const CAMERAS = [
    { nom: 'La Terre vue de la Station spatiale', detail: 'Caméra HD externe de l’ISS, flux officiel de la NASA.', source: 'NASA', lien: 'https://www.youtube.com/watch?v=ROboUHfPUrU' },
    { nom: 'La Terre en 4K depuis l’ISS', detail: 'Les caméras Sen de la Station, en continu.', source: 'Sen', lien: 'https://youtu.be/fO9e9jnhYK8' },
    { nom: 'Les ports de Lorient et de Groix', detail: 'Plusieurs webcams de Bretagne Sud : ports, plage du Loch, rade.', source: 'Lorient Tourisme', lien: 'https://www.lorientbretagnesudtourisme.fr/fr/pratique/webcam/' },
    { nom: 'La nature en direct', detail: 'Faune et paysages du monde entier, réseau de caméras Explore.org.', source: 'Explore.org', lien: 'https://explore.org/livecams' },
  ]
  const RAFRAICHIR_VUES = 5 * 60 * 1000

  // Une vue en direct : l'image entière (jamais étirée ni rognée), puis son nom,
  // sa source et l'heure de l'image.
  DESSINS.vueDirect = (ctx, W, H, d) => {
    verre(ctx, 4, 4, W - 8, H - 8, 24, { accent: C.cyan, dense: true })
    const m = 22
    const hautImage = H * 0.7
    if (d.image) {
      const r = Math.min((W - 2 * m) / d.image.width, (hautImage - m) / d.image.height)
      const w = d.image.width * r
      const h = d.image.height * r
      ctx.save()
      T.chemin(ctx, (W - w) / 2, m, w, h, 14); ctx.clip()
      ctx.drawImage(d.image, (W - w) / 2, m, w, h)
      ctx.restore()
    } else {
      ctx.fillStyle = C.doux
      ctx.textAlign = 'center'
      ctx.font = `${H * 0.06}px ${SANS}`
      ctx.fillText(d.sous || 'Chargement de l’image…', W / 2, hautImage / 2)
    }
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.045}px ${SANS}`
    T.capitales(ctx, d.image ? '● En direct' + (d.heure ? ' · image de ' + d.heure : '') : '○ Vue en direct', m + 6, hautImage + H * 0.07)
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.068}px ${SERIF}`
    ctx.fillText(d.nom || '', m + 6, hautImage + H * 0.155)
    ctx.fillStyle = C.cyan
    ctx.font = `500 ${H * 0.048}px ${SANS}`
    ctx.fillText((d.source || '') + '  ·  en savoir plus ▸', m + 6, hautImage + H * 0.24)
  }

  async function chargerVue(el) {
    const v = el.donnees
    try {
      const res = await fetch('/api/vue?id=' + encodeURIComponent(v.id))
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const date = res.headers.get('x-vue-date')
      const url = URL.createObjectURL(await res.blob())
      const img = new Image()
      await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = url })
      const heure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(date ? new Date(date) : new Date())
      if (v.image && v.image.src) URL.revokeObjectURL(v.image.src)
      maj(el, { image: img, heure, sous: '' })
    } catch (e) {
      // On garde la dernière image reçue ; sinon on le dit, sans alarme.
      if (!v.image) maj(el, { sous: 'Cette vue ne répond pas pour l’instant.' })
    }
  }

  function construireObservatoire() {
    const s = nouvelleSalle('observatoire')
    plaque(s, { w: 3.0, h: 0.7, dessin: 'texte', position: '0 3.0 -3.2', donnees: { titre: 'Observatoire', texte: 'Le monde en direct. Au centre, la Terre maintenant ; autour, des vues en direct ; sur les côtés, des vidéos à ouvrir à côté.' } })
    // Au centre : la carte de la Terre en direct (jour et nuit, Station spatiale, séismes).
    if (window.DIRECT) window.DIRECT.carte(s, OUTILS, { position: '0 1.75 -2.7' })
    // Les vues en direct, de part et d'autre de la carte. La liste vient du serveur.
    const vues = []
    fetch('/api/vue', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : []))
      .then((liste) => {
        liste.slice(0, 4).forEach((v, i) => {
          const angle = [-68, -45, 45, 68][i]
          const { position, rotation } = surCercle(angle, 3.4, 0)
          const el = plaque(s, {
            w: 1.25, h: 1.25, dessin: 'vueDirect',
            position: `${position.x} 1.75 ${position.z}`, rotation: `0 ${rotation.y} 0`,
            donnees: Object.assign({}, v), clic: () => ouvrirDehors(v.page, v.nom),
          })
          vues.push(el)
          if (salleCourante === 'observatoire') chargerVue(el)
        })
        rafraichirCliquables()
      })
      .catch(() => { /* sans vues en direct, la salle garde la carte et les vidéos */ })
    let minuterie = null
    s.addEventListener('entree-salle', () => {
      vues.forEach(chargerVue)
      minuterie = setInterval(() => vues.forEach(chargerVue), RAFRAICHIR_VUES)
    })
    s.addEventListener('sortie-salle', () => { clearInterval(minuterie); minuterie = null })
    // Les flux vidéo, plus loin sur les côtés.
    CAMERAS.forEach((c, i) => {
      const angle = [-118, -94, 94, 118][i] ?? (i - (CAMERAS.length - 1) / 2) * 26
      const { position, rotation } = surCercle(angle, 3.4, 0)
      plaque(s, {
        w: 1.2, h: 0.83, dessin: 'camera',
        position: `${position.x} 1.7 ${position.z}`, rotation: `0 ${rotation.y} 0`,
        donnees: c, clic: () => ouvrirDehors(c.lien, c.nom),
      })
    })
    plaque(s, { w: 1.0, h: 0.24, dessin: 'bouton', donnees: { texte: '↩  Retour au Hub' }, position: '0 0.7 -1.6', rotation: '-20 0 0', clic: () => allerA('hub') })
    return s
  }

  function construireTest() {
    const s = nouvelleSalle('test')
    s.innerHTML = `
      <a-sphere radius="0.45" position="0 1.6 -3" segments-width="48" segments-height="24"
        material="color: ${V.sphere}; emissive: ${V.sphereLueur}; emissiveIntensity: 0.35; roughness: 0.3"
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
      // Les poignées : ce qu'on peut viser pour attraper un objet, sans que ce soit un bouton.
      s.querySelectorAll('[data-poignee]').forEach((el) => {
        el.classList.toggle('poignee', id === salleCourante && el.dataset.poignee === '1' && el.object3D.visible)
      })
    }
  }

  // Filet de sécurité pour le casque : à l'appui sur la gâchette (ou la pression
  // « select » WebXR), on clique sur ce que le rayon de cette manette vise.
  // Si on ferme la page depuis les Actualités, ce qui a été vu compte quand même.
  window.addEventListener('pagehide', () => { if (salleCourante === 'actualites') salles.actualites.emit('sortie-salle', null, false) })

  // Recentrer : remet le devant de la personne là où elle regarde maintenant. Utile
  // allongée : on tourne la tête vers le haut, on appuie, et le Hub se remet droit.
  // On ne touche qu'au « corps » (rig), pas à la tête : le casque garde sa position.
  function recentrer() {
    const cam = document.getElementById('camera').object3D
    const rig = document.getElementById('rig').object3D
    const dir = new THREE.Vector3()
    cam.getWorldDirection(dir)
    dir.y = 0
    if (dir.lengthSq() < 1e-6) return
    dir.normalize()
    const theta = Math.atan2(-dir.x, -dir.z) // rotation qui amène le regard sur l'avant (-z)
    rig.rotation.y -= theta
  }

  function brancherManettes() {
    document.querySelectorAll('[laser-controls]').forEach((main) => {
      // Ce que le rayon survole en ce moment : le survol est fiable même quand le
      // rayon ne remonte pas la liste « intersectedEls » au moment de la gâchette.
      const survole = new Set()
      main.addEventListener('raycaster-intersected', (ev) => survole.add(ev.detail.el))
      main.addEventListener('raycaster-intersected-cleared', (ev) => survole.delete(ev.detail.el))
      const viser = () => {
        const r = main.components.raycaster
        const candidats = [...((r && r.intersectedEls) || []), ...survole]
        const cible = candidats.find((e) => e.classList.contains('cliquable'))
        if (cible) cible.emit('click', { source: 'gachette' })
      }
      main.addEventListener('triggerdown', viser)
      main.addEventListener('selectstart', viser)
      // Gâchette latérale : attraper ce que le rayon vise, s'il s'attrape.
      const attraper = () => {
        if (tenu) return
        const r = main.components.raycaster
        const candidats = [...((r && r.intersectedEls) || []), ...survole]
        const cible = candidats.map((e) => e.closest && e.closest('[attrapable]')).find(Boolean)
        if (cible && cible.object3D.visible) attraperDans(main, cible)
      }
      const relacher = () => { if (tenu && tenu.main === main) lacher() }
      main.addEventListener('gripdown', attraper)
      main.addEventListener('gripup', relacher)
      // Bouton menu (et X / Y sur les manettes Quest) : recentrer.
      ;['menudown', 'xbuttondown', 'ybuttondown'].forEach((nom) => main.addEventListener(nom, recentrer))
    })
    // Sur ordinateur, pour essayer sans casque.
    window.addEventListener('keydown', (ev) => {
      // Pas pendant qu'on tape un texte (bulle, mot).
      if (ev.target && /^(INPUT|TEXTAREA)$/.test(ev.target.tagName)) return
      if (ev.key === 'r' || ev.key === 'R') recentrer()
    })
  }

  const voile = document.getElementById('voile')
  function fondu(de, a, ms) {
    return new Promise((fin) => {
      voile.setAttribute('visible', true)
      const t0 = performance.now()
      // Pas de requestAnimationFrame ici : en mode casque (WebXR), la page ne reçoit
      // plus ses images ordinaires, le fondu ne finissait jamais et la salle ne changeait pas.
      const pas = () => {
        const k = Math.min((performance.now() - t0) / ms, 1)
        voile.setAttribute('material', 'opacity', de + (a - de) * k)
        if (k < 1) setTimeout(pas, 16)
        else { if (a === 0) voile.setAttribute('visible', false); fin() }
      }
      pas()
    })
  }

  // ---- La vue -------------------------------------------------------------------
  //
  // Chaque salle s'ouvre face à son contenu (vers -z). Sans cela, on entrait avec
  // le cap qu'on avait dans le Hub pour viser le portail : dans les Actualités ou
  // le Cap, on se retrouvait dos au contenu, devant une scène vide.
  // - Sur ordinateur : la souris tourne la caméra (look-controls) ; on remet ce
  //   cap à zéro, et le corps (rig) aussi.
  // - Au casque : on ne commande pas la tête ; on tourne le corps pour que le
  //   devant de la salle arrive là où la personne regarde (comme « recentrer »).
  const camEl = document.getElementById('camera')
  const rigEl = document.getElementById('rig')
  let animVue = 0
  function regardsBureau() {
    const lc = camEl.components['look-controls']
    return lc && lc.yawObject && lc.pitchObject && !scene.is('vr-mode') ? lc : null
  }
  // `inclinaison` (radians, négatif = vers le bas) : dans les salles, les boutons
  // sont bas et proches ; un regard à peine baissé les montre avec le titre.
  function remettreVue(inclinaison) {
    if (scene.is('vr-mode')) { recentrer(); return }
    animVue++
    rigEl.object3D.rotation.y = 0
    const lc = regardsBureau()
    if (lc) { lc.yawObject.rotation.y = 0; lc.pitchObject.rotation.x = inclinaison || 0 }
  }
  // Tourne doucement la vue (ordinateur) vers un cap, en radians (0 = le devant).
  function tournerVue(cap, ms) {
    const lc = regardsBureau()
    if (!lc) return
    // On reporte le cap du corps dans celui de la caméra : un seul angle à animer.
    const depart = lc.yawObject.rotation.y + rigEl.object3D.rotation.y
    rigEl.object3D.rotation.y = 0
    lc.yawObject.rotation.y = depart
    let delta = (cap - depart) % (2 * Math.PI)
    if (delta > Math.PI) delta -= 2 * Math.PI
    if (delta < -Math.PI) delta += 2 * Math.PI
    const p0 = lc.pitchObject.rotation.x
    const t0 = performance.now()
    const n = ++animVue
    const pas = () => {
      if (n !== animVue) return
      const k = Math.min((performance.now() - t0) / (ms || 600), 1)
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
      lc.yawObject.rotation.y = depart + delta * e
      lc.pitchObject.rotation.x = p0 * (1 - e)
      if (k < 1) requestAnimationFrame(pas)
    }
    pas()
  }
  function capActuel() {
    const lc = regardsBureau()
    return lc ? lc.yawObject.rotation.y + rigEl.object3D.rotation.y : 0
  }
  // Ramener le regard vers le devant de la salle (là où s'ouvre le livre).
  function regarderDevant(doux) {
    if (scene.is('vr-mode')) {
      if (!doux) { recentrer(); return }
      fondu(0, 1, 160).then(() => { recentrer(); return fondu(1, 0, 260) })
      return
    }
    if (doux) tournerVue(0, 700)
    else remettreVue()
  }
  // Sur ordinateur, les flèches tournent la vue (la souris n'est pas obligatoire).
  window.addEventListener('keydown', (ev) => {
    if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return
    if (ev.target && ev.target.closest && ev.target.closest('input, textarea, select, button, a, [role="dialog"]')) return
    const pas = THREE.MathUtils.degToRad(25)
    if (ev.key === 'ArrowLeft') { tournerVue(capActuel() + pas, 300); ev.preventDefault() }
    else if (ev.key === 'ArrowRight') { tournerVue(capActuel() - pas, 300); ev.preventDefault() }
  })
  // Champ de vision sur écran : 80° en hauteur (valeur d'A-Frame) étire beaucoup
  // les bords d'un écran large, où les étiquettes deviennent petites et penchées.
  // Au casque, c'est le casque qui fixe le champ de vision : ceci ne joue pas.
  function ajusterChamp() {
    const r = window.innerWidth / Math.max(1, window.innerHeight)
    camEl.setAttribute('camera', 'fov', r > 1.2 ? 70 : r > 0.9 ? 75 : 80)
  }
  ajusterChamp()
  window.addEventListener('resize', ajusterChamp)

  // ---- L'historique du navigateur ------------------------------------------------
  //
  // Entrer dans une salle depuis le Hub ajoute une page à l'historique : le bouton
  // Précédent du navigateur ramène au Hub au lieu de quitter le site. D'une salle
  // à une autre, on remplace : Précédent ramène toujours au Hub.
  function noterHistorique(id, venantDe, depuisHistorique) {
    if (depuisHistorique) return
    const etat = history.state && history.state.hoSalle ? history.state : null
    if (id === 'hub') {
      // On était entré par le Hub : revenir en arrière garde l'historique propre.
      if (etat) history.back()
      else history.replaceState(null, '', location.pathname + location.search)
    } else if (venantDe === 'hub') {
      history.pushState({ hoSalle: id }, '', '#' + id)
    } else {
      history.replaceState(etat ? { hoSalle: id } : null, '', '#' + id)
    }
  }
  function suivreAdresse() {
    const voulu = decodeURIComponent(location.hash.slice(1))
    if (voulu && !salles[voulu]) avertirSalleInconnue(voulu)
    allerA(salles[voulu] ? voulu : 'hub', false, true)
  }
  window.addEventListener('popstate', suivreAdresse)
  window.addEventListener('hashchange', suivreAdresse)
  function avertirSalleInconnue(voulu) {
    const texte = `Il n’y a pas de salle « ${voulu.slice(0, 40)} ». Te voici dans le Hub.`
    annoncer(texte)
    window.dispatchEvent(new CustomEvent('hub:avis', { detail: { texte } }))
  }

  // Les noms à afficher hors de la scène (menu texte, titre de l'onglet).
  const NOMS_SALLES = { hub: 'Le Hub', test: 'Salle d’essai' }
  function nomSalle(id) {
    const p = PORTAILS.find((x) => x.id === id)
    return p ? p.nom : NOMS_SALLES[id] || id
  }

  let versSalle = null
  async function allerA(id, sansFondu, depuisHistorique) {
    if (!salles[id] || id === salleCourante || id === versSalle) return
    versSalle = id
    const venantDe = salleCourante
    if (!sansFondu) await fondu(0, 1, 280)
    if (salleCourante) {
      salles[salleCourante].emit('sortie-salle', null, false)
      salles[salleCourante].setAttribute('visible', false)
    }
    salles[id].setAttribute('visible', true)
    // Les pièces fermées (classe, gare) n'ont pas la tour autour d'elles.
    if (tourEl) tourEl.setAttribute('visible', !['classe', 'gare', 'cap'].includes(id))
    if (panneauLien) fermerLien()
    salleCourante = id
    if (window.Ambiance) window.Ambiance.salle(id)
    salles[id].emit('entree-salle', null, false)
    poserCiel(id)
    if (window.DIRECT) window.DIRECT.salle(id)
    if (id !== 'actualites' && lecture) fermer()
    remettreVue(id === 'hub' ? 0 : THREE.MathUtils.degToRad(-7))
    rafraichirCliquables()
    noterHistorique(id, venantDe, depuisHistorique)
    versSalle = null
    document.title = (id === 'hub' ? 'Le Hub' : nomSalle(id) + ' · Le Hub') + ' · Horizon Ouvert'
    window.dispatchEvent(new CustomEvent('hub:salle', { detail: { id, nom: nomSalle(id) } }))
    if (!sansFondu) await fondu(1, 0, 380)
  }

  // Les salles écrites dans leur propre fichier (frise.js…) se déclarent dans
  // window.HUB_SALLES ; le Hub les construit en leur passant ses outils.
  // `savoirs` : la banque d'Apprendre et son historique, partagés (Repérage y note
  // ses réponses ; un seul endroit écrit horizon-ouvert.apprendre.v1).
  const OUTILS = { C, SANS, SERIF, DESSINS, rect, paragraphe, plaque, maj, surCercle, nouvelleSalle, allerA, rafraichirCliquables, ciel, ciels: CIELS, savoirs: { banque, noter, derniere, NOMS } }

  function demarrer() {
    scene.object3D.add(sphereCiel)
    // Le ciel suit l'heure et la météo réelles (direct.js).
    if (window.DIRECT) window.DIRECT.installerCiel(scene, sphereCiel, THREE)
    tourEl = construireTour(scene)
    construireHub()
    construireActualites()
    construireApprendre()
    construireExercer()
    construireEntrainement()
    construirePatrimoine()
    construireDessin()
    construireClasse()
    construireGare()
    construireObservatoire()
    construireSilence()
    construireDomaines()
    construireCap()
    construireTest()
    for (const construire of window.HUB_SALLES || []) {
      try { construire(OUTILS) } catch (e) { console.error('[hub] salle non construite', e) }
    }
    brancherManettes()
    // Arrivée directe dans une salle (#langues) : le Hub est glissé en dessous dans
    // l'historique, pour que Précédent y ramène au lieu de quitter le site.
    const depart = decodeURIComponent(location.hash.slice(1))
    history.replaceState(null, '', location.pathname + location.search)
    allerA('hub', true)
    if (salles[depart]) allerA(depart, true)
    else if (depart) avertirSalleInconnue(depart)
    // Pour le menu texte (menu.js) : la liste des activités et de quoi y aller.
    window.HUB = {
      familles: () => rangerPortails().map((f) => ({ nom: f.nom, portails: f.portails.map((p) => ({ id: p.id, nom: p.nom, sous: p.sous, lien: p.lien || null })) })),
      allerA: (id) => allerA(id),
      ouvrirLien,
      salle: () => salleCourante,
      nom: nomSalle,
    }
    window.dispatchEvent(new CustomEvent('hub:pret', { detail: { id: salleCourante, nom: nomSalle(salleCourante) } }))
    window.__hub = { allerA, salles: () => salleCourante } // pour les tests
  }

  // Les toiles sont dessinées une fois : on attend Inter (au plus 2,5 s).
  const pret = T.polices()
  const lancer = () => pret.then(demarrer)
  if (scene.hasLoaded) lancer()
  else scene.addEventListener('loaded', lancer)
})()
