/* Le Hub en direct : ce qui change dans le vrai monde change aussi ici.
 *
 * - Le ciel suit l'heure : le vrai soleil et la vraie lune (astres.js), à leur place
 *   vus du lieu choisi (Morlaix par défaut), les étoiles la nuit, une lumière plus
 *   chaude à l'aube et au soir.
 * - La météo réelle de ce lieu (Open-Meteo, sans clé) : pluie, neige, nuages sur la tour.
 * - L'Observatoire : une carte de la Terre maintenant (jour et nuit, la Station
 *   spatiale qui file, les séismes des dernières 24 h, d'après l'USGS).
 *
 * Tout se calcule ou se lit dans le navigateur. Une source qui ne répond pas laisse
 * simplement le ciel tel quel : rien n'est inventé.
 *
 * Orientation du Hub : le devant (-Z) regarde le sud, comme une terrasse au soleil
 * de midi. L'est est donc à gauche (-X), l'ouest à droite.
 */
(function () {
  // Le lieu dont on voit le ciel et la météo : Morlaix par défaut (choix de Victor),
  // une autre ville au choix, retenue dans le navigateur.
  const LIEUX = [
    { nom: 'Morlaix', lat: 48.5775, lon: -3.8279 },
    { nom: 'Brest', lat: 48.3904, lon: -4.4861 },
    { nom: 'Quimper', lat: 47.9960, lon: -4.1024 },
    { nom: 'Lorient', lat: 47.7483, lon: -3.3700 },
    { nom: 'Saint-Brieuc', lat: 48.5141, lon: -2.7603 },
    { nom: 'Rennes', lat: 48.1173, lon: -1.6778 },
    { nom: 'Nantes', lat: 47.2184, lon: -1.5536 },
    { nom: 'Paris', lat: 48.8566, lon: 2.3522 },
    { nom: 'Lyon', lat: 45.7640, lon: 4.8357 },
    { nom: 'Bordeaux', lat: 44.8378, lon: -0.5792 },
    { nom: 'Toulouse', lat: 43.6047, lon: 1.4442 },
    { nom: 'Marseille', lat: 43.2965, lon: 5.3698 },
    { nom: 'Lille', lat: 50.6292, lon: 3.0573 },
    { nom: 'Strasbourg', lat: 48.5734, lon: 7.7521 },
  ].map((l) => ({ ...l, fuseau: 'Europe/Paris' }))
  const LIEU_CLE = 'horizon-ouvert.lieu.v1'
  let LIEU = LIEUX[0]
  let lieuLisible = true
  try {
    const brut = localStorage.getItem(LIEU_CLE)
    if (brut) {
      const l = JSON.parse(brut)
      if (l && typeof l.nom === 'string' && Number.isFinite(l.lat) && Number.isFinite(l.lon)) LIEU = { fuseau: 'Europe/Paris', ...l }
    }
  } catch (e) { lieuLisible = false } // stockage illisible : on ne l'écrasera pas
  function choisirLieu(l) {
    LIEU = { fuseau: 'Europe/Paris', ...l }
    if (lieuLisible) {
      try { localStorage.setItem(LIEU_CLE, JSON.stringify(LIEU)) } catch (e) { /* stockage plein ou fermé */ }
    }
    etat.meteo = null
    majCiel()
    lireMeteo()
    prevenir()
    return LIEU
  }
  // Une ville par son nom (géocodage Open-Meteo, sans clé). Renvoie le lieu, ou null.
  async function chercherLieu(texte) {
    const q = new URLSearchParams({ name: texte.trim(), count: '1', language: 'fr', format: 'json' })
    try {
      const d = await json('https://geocoding-api.open-meteo.com/v1/search?' + q)
      const r = d.results && d.results[0]
      if (!r) return null
      return choisirLieu({ nom: r.name, lat: r.latitude, lon: r.longitude, fuseau: r.timezone || 'Europe/Paris' })
    } catch (e) { console.warn('[direct] lieu introuvable', e); return null }
  }
  const A = window.ASTRES
  const T = window.HUB_THEME
  const RAD = Math.PI / 180

  // Les salles en plein air reçoivent la météo ; le ciel (soleil, lune, étoiles)
  // se voit partout sauf dans la classe, qui est fermée.
  const PLEIN_AIR = ['hub', 'observatoire', 'cap', 'silence']
  const SANS_CIEL = ['classe']

  const etat = {
    meteo: null, // { temperature, code, nuages, pluie, neige, vent, heure }
    iss: null, // { lat, lon, altitude, vitesse }
    trajet: [], // positions passées de la Station [[lat, lon], ...]
    seismes: null, // [{ m, lieu, t, lat, lon }]
    // Une source qui échoue le dit (au lieu d'afficher « arrive… » pour toujours) ; elle est réessayée.
    echec: { iss: false, seismes: false, meteo: false },
  }
  const abonnes = new Set()
  const prevenir = () => abonnes.forEach((f) => { try { f(etat) } catch (e) { console.warn('[direct]', e) } })

  async function json(url) {
    const r = await fetch(url, { headers: { accept: 'application/json' } })
    if (!r.ok) throw new Error(url + ' ' + r.status)
    return r.json()
  }

  // ---- Météo ------------------------------------------------------------------

  // Codes météo de l'OMM, en mots simples.
  function motMeteo(code) {
    if (code === 0) return 'ciel dégagé'
    if (code === 1) return 'plutôt dégagé'
    if (code === 2) return 'quelques nuages'
    if (code === 3) return 'couvert'
    if (code === 45 || code === 48) return 'brouillard'
    if (code >= 51 && code <= 57) return 'bruine'
    if (code === 61 || code === 80) return 'pluie faible'
    if (code === 63 || code === 81) return 'pluie'
    if (code === 65 || code === 82) return 'forte pluie'
    if (code === 66 || code === 67) return 'pluie verglaçante'
    if (code === 71 || code === 85) return 'neige faible'
    if (code === 73 || code === 75 || code === 86) return 'neige'
    if (code === 77) return 'grains de neige'
    if (code >= 95) return 'orage'
    return 'temps variable'
  }

  async function lireMeteo() {
    const q = new URLSearchParams({
      latitude: String(LIEU.lat), longitude: String(LIEU.lon),
      current: 'temperature_2m,weather_code,cloud_cover,precipitation,rain,showers,snowfall,wind_speed_10m',
      timezone: 'auto',
    })
    const pour = LIEU
    try {
      const d = await json('https://api.open-meteo.com/v1/forecast?' + q)
      const c = d.current || {}
      if (pour !== LIEU) return // on a changé de lieu entre-temps
      etat.meteo = {
        temperature: c.temperature_2m, code: c.weather_code, nuages: c.cloud_cover || 0,
        pluie: (c.rain || 0) + (c.showers || 0) + (c.weather_code >= 51 && c.weather_code <= 67 ? 0.2 : 0),
        neige: (c.snowfall || 0) + ([71, 73, 75, 77, 85, 86].includes(c.weather_code) ? 0.2 : 0),
        vent: c.wind_speed_10m, mot: motMeteo(c.weather_code), heure: Date.now(),
      }
      prevenir()
      etat.echec.meteo = false
    } catch (e) { etat.echec.meteo = true; console.warn('[direct] météo indisponible', e); prevenir(); setTimeout(lireMeteo, 60000) }
  }

  // ---- Station spatiale et séismes ---------------------------------------------

  const ISS = 'https://api.wheretheiss.at/v1/satellites/25544'
  async function lireISS() {
    try {
      const d = await json(ISS)
      etat.iss = { lat: d.latitude, lon: d.longitude, altitude: d.altitude, vitesse: d.velocity }
      etat.trajet.push([d.latitude, d.longitude])
      if (etat.trajet.length > 140) etat.trajet.shift()
      etat.echec.iss = false
      prevenir()
    } catch (e) { etat.echec.iss = true; console.warn('[direct] position de la Station indisponible', e); prevenir() }
  }
  // Les 50 dernières minutes de trajet, pour voir tout de suite la courbe de l'orbite.
  async function lireTrajet() {
    const now = Math.floor(Date.now() / 1000)
    const ts = Array.from({ length: 10 }, (_, i) => now - (10 - i) * 300)
    try {
      const d = await json(ISS + '/positions?timestamps=' + ts.join(','))
      if (Array.isArray(d)) etat.trajet = d.map((p) => [p.latitude, p.longitude]).concat(etat.trajet)
    } catch (e) { /* le trajet se dessinera au fil des minutes */ }
  }

  async function lireSeismes() {
    try {
      const d = await json('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson')
      etat.seismes = (d.features || []).map((f) => ({
        m: f.properties.mag, lieu: f.properties.place || '', t: f.properties.time,
        lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
      })).filter((s) => typeof s.m === 'number')
      etat.echec.seismes = false
      prevenir()
    } catch (e) { etat.echec.seismes = true; console.warn('[direct] séismes indisponibles', e); prevenir(); setTimeout(lireSeismes, 120000) }
  }

  // ---- Le ciel ----------------------------------------------------------------

  let THREE = null
  let sphere = null
  let groupeCiel = null
  let soleilSp = null
  let luneSp = null
  let luneCanvas = null
  let luneTex = null
  let etoiles = null
  let pluie = null
  let neige = null
  let salle = 'hub'

  function disque(taille, dessiner) {
    const c = document.createElement('canvas')
    c.width = c.height = taille
    dessiner(c.getContext('2d'), taille)
    return c
  }

  function spriteDe(canvas, echelle) {
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }))
    sp.scale.setScalar(echelle)
    sp.renderOrder = -1
    return sp
  }

  // La lune telle qu'on la voit : la part éclairée, du bon côté (vue d'Europe :
  // croissante éclairée à droite).
  function dessinerLune(phase) {
    const g = luneCanvas.getContext('2d')
    const n = luneCanvas.width
    const r = n * 0.32
    const c = n / 2
    g.clearRect(0, 0, n, n)
    const halo = g.createRadialGradient(c, c, r * 0.8, c, c, n / 2)
    halo.addColorStop(0, 'rgba(220,230,255,0.25)'); halo.addColorStop(1, 'rgba(220,230,255,0)')
    g.fillStyle = halo; g.fillRect(0, 0, n, n)
    g.fillStyle = 'rgba(60,70,95,0.55)' // la part dans l'ombre, à peine visible
    g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.fill()
    // Terminateur : demi-disque éclairé + demi-ellipse dont la largeur suit la phase.
    const croissante = phase < 0.5
    const k = Math.cos(phase * 2 * Math.PI) // 1 nouvelle, -1 pleine
    g.fillStyle = '#EEF2FA'
    g.beginPath()
    g.arc(c, c, r, -Math.PI / 2, Math.PI / 2, !croissante)
    g.ellipse(c, c, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, (k > 0) === croissante)
    g.fill()
    if (luneTex) luneTex.needsUpdate = true
  }

  // Direction dans la scène pour un azimut et une hauteur (voir l'orientation en tête).
  function direction(az, el, rayon) {
    const ce = Math.cos(el * RAD)
    return new THREE.Vector3(-Math.sin(az * RAD) * ce * rayon, Math.sin(el * RAD) * rayon, Math.cos(az * RAD) * ce * rayon)
  }

  function majCiel() {
    if (!groupeCiel) return
    const maintenant = new Date()
    const s = A.soleil(maintenant, LIEU.lat, LIEU.lon)
    const l = A.lune(maintenant, LIEU.lat, LIEU.lon)
    const nuages = etat.meteo ? etat.meteo.nuages / 100 : 0
    const voile = 1 - 0.75 * nuages
    soleilSp.position.copy(direction(s.azimut, s.elevation, 420))
    soleilSp.visible = s.elevation > -1
    soleilSp.material.opacity = Math.min(1, (s.elevation + 1) / 4) * voile
    luneSp.position.copy(direction(l.azimut, l.elevation, 410))
    luneSp.visible = l.elevation > -1
    luneSp.material.opacity = Math.min(1, (l.elevation + 1) / 4) * (s.elevation > 5 ? 0.45 : 1) * voile
    dessinerLune(l.phase)
    // Les étoiles paraissent quand le soleil passe sous l'horizon (crépuscule civil à -6°).
    etoiles.material.opacity = Math.max(0, Math.min(1, (-s.elevation - 2) / 10)) * (1 - 0.9 * nuages)
    etoiles.visible = etoiles.material.opacity > 0.01
    // La teinte du ciel : sombre la nuit, un peu plus claire le jour, chaude à l'aube et au soir.
    const e = s.elevation
    const jour = Math.max(0, Math.min(1, (e + 6) / 16))
    const dore = Math.max(0, 1 - Math.abs(e - 2) / 8)
    const base = 0.72 + 0.4 * jour - 0.12 * nuages * jour
    sphere.material.color.setRGB(base + 0.22 * dore, base + 0.06 * dore, base - 0.08 * dore + 0.05 * jour)
  }

  function installerCiel(scene, sphereCiel, three) {
    THREE = three
    sphere = sphereCiel
    groupeCiel = new THREE.Group()
    soleilSp = spriteDe(disque(256, (g, n) => {
      const r = n / 2
      const d = g.createRadialGradient(r, r, 0, r, r, r)
      d.addColorStop(0, 'rgba(255,240,200,1)'); d.addColorStop(0.12, 'rgba(255,222,150,1)')
      d.addColorStop(0.2, 'rgba(255,209,102,0.55)'); d.addColorStop(0.5, 'rgba(255,209,102,0.12)'); d.addColorStop(1, 'rgba(255,209,102,0)')
      g.fillStyle = d; g.fillRect(0, 0, n, n)
    }), 90)
    luneCanvas = disque(256, () => {})
    luneSp = spriteDe(luneCanvas, 34)
    luneTex = luneSp.material.map
    // Des étoiles fixes, sur la moitié haute du ciel.
    const n = 900
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 * Math.PI
      const v = Math.acos(0.05 + Math.random() * 0.95)
      pos.set([400 * Math.sin(v) * Math.cos(u), 400 * Math.cos(v), 400 * Math.sin(v) * Math.sin(u)], i * 3)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    etoiles = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.6, sizeAttenuation: true, transparent: true, depthWrite: false }))
    etoiles.renderOrder = -1
    groupeCiel.add(etoiles, soleilSp, luneSp)
    scene.object3D.add(groupeCiel)
    installerMeteo(scene)
    majCiel()
    setInterval(majCiel, 60000)
    lireMeteo()
    setInterval(() => { if (!document.hidden) lireMeteo() }, 15 * 60000)
    abonnes.add(() => { majCiel(); majMeteo() })
  }

  // ---- Pluie et neige -----------------------------------------------------------

  const N_GOUTTES = 700
  const N_FLOCONS = 500
  function installerMeteo(scene) {
    const g = new Float32Array(N_GOUTTES * 6)
    for (let i = 0; i < N_GOUTTES; i++) placerGoutte(g, i, Math.random() * 12)
    const geoP = new THREE.BufferGeometry()
    geoP.setAttribute('position', new THREE.BufferAttribute(g, 3))
    pluie = new THREE.LineSegments(geoP, new THREE.LineBasicMaterial({ color: 0xa9c4e8, transparent: true, opacity: 0.35, depthWrite: false }))
    pluie.visible = false
    pluie.frustumCulled = false
    const f = new Float32Array(N_FLOCONS * 3)
    for (let i = 0; i < N_FLOCONS; i++) placerFlocon(f, i, Math.random() * 10)
    const geoN = new THREE.BufferGeometry()
    geoN.setAttribute('position', new THREE.BufferAttribute(f, 3))
    neige = new THREE.Points(geoN, new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, transparent: true, opacity: 0.85, depthWrite: false }))
    neige.visible = false
    neige.frustumCulled = false
    scene.object3D.add(pluie, neige)
    scene.setAttribute('hub-direct', '')
  }
  // Autour de la personne, entre 1,2 et 9 m : rien ne tombe sur son nez.
  function auHasard() {
    const a = Math.random() * Math.PI * 2
    const r = 1.2 + Math.random() * 7.8
    return [Math.cos(a) * r, Math.sin(a) * r]
  }
  function placerGoutte(g, i, y) {
    const [x, z] = auHasard()
    g.set([x, y, z, x + 0.02, y + 0.28, z], i * 6)
  }
  function placerFlocon(f, i, y) {
    const [x, z] = auHasard()
    f.set([x, y, z], i * 3)
  }

  function majMeteo() {
    if (!pluie) return
    const m = etat.meteo
    const dehors = PLEIN_AIR.includes(salle)
    pluie.visible = !!(dehors && m && m.pluie > 0)
    neige.visible = !!(dehors && m && m.neige > 0)
    if (m) pluie.material.opacity = Math.min(0.55, 0.22 + m.pluie * 0.08)
  }

  AFRAME.registerComponent('hub-direct', {
    tick(t, dt) {
      const s = Math.min(dt || 16, 100) / 1000
      if (pluie && pluie.visible) {
        const a = pluie.geometry.attributes.position
        const g = a.array
        for (let i = 0; i < N_GOUTTES; i++) {
          const k = i * 6
          g[k + 1] -= 9 * s; g[k + 4] -= 9 * s
          if (g[k + 1] < 0) placerGoutte(g, i, 10 + Math.random() * 2)
        }
        a.needsUpdate = true
      }
      if (neige && neige.visible) {
        const a = neige.geometry.attributes.position
        const f = a.array
        for (let i = 0; i < N_FLOCONS; i++) {
          const k = i * 3
          f[k + 1] -= 0.7 * s
          f[k] += Math.sin(t / 900 + i) * 0.15 * s
          if (f[k + 1] < 0) placerFlocon(f, i, 9 + Math.random())
        }
        a.needsUpdate = true
      }
    },
  })

  // ---- La carte de la Terre (Observatoire) ----------------------------------------

  // Est-ce que (lat, lon) est sur la terre ferme ? (rayon horizontal, pair / impair)
  function surTerre(lat, lon) {
    const terres = window.HUB_TERRES || []
    const x = lon * 10
    const y = lat * 10
    let dedans = false
    for (const r of terres) {
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1]
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans
      }
    }
    return dedans
  }

  const LAT_HAUT = 80
  const LAT_BAS = -60
  function dessinerTerre(ctx, W, H, d) {
    const { C, SANS } = T
    T.verre(ctx, 4, 4, W - 8, H - 8, 26, { accent: C.cyan, dense: true })
    const m = W * 0.022
    const haut = H * 0.12
    const lw = W - 2 * m
    const lh = (lw * (LAT_HAUT - LAT_BAS)) / 360
    const X = (lon) => m + ((lon + 180) / 360) * lw
    const Y = (lat) => haut + ((LAT_HAUT - lat) / (LAT_HAUT - LAT_BAS)) * lh
    // Titre
    ctx.textAlign = 'left'
    ctx.fillStyle = C.or
    ctx.font = `600 ${H * 0.045}px ${SANS}`
    T.capitales(ctx, '● En direct', m, H * 0.075)
    const decale = ctx.measureText('● EN DIRECT').width * 1.25 + H * 0.04
    ctx.fillStyle = C.texte
    ctx.font = `600 ${H * 0.06}px ${SANS}`
    ctx.fillText('La Terre, maintenant', m + decale, H * 0.08)
    // Océan, puis terres
    ctx.save()
    ctx.beginPath(); ctx.rect(m, haut, lw, lh); ctx.clip()
    ctx.fillStyle = '#0E1834'
    ctx.fillRect(m, haut, lw, lh)
    ctx.fillStyle = '#22355C'
    ctx.strokeStyle = 'rgba(79,209,255,0.55)'
    ctx.lineWidth = Math.max(1, W / 900)
    for (const r of window.HUB_TERRES || []) {
      // Une île coupée par la ligne de changement de date (Fidji, Tchoukotka) : on lève
      // le crayon au saut, sinon un trait traverserait toute la carte.
      let coupe = false
      for (let i = 2; i < r.length; i += 2) if (Math.abs(r[i] - r[i - 2]) > 1800) coupe = true
      ctx.beginPath()
      for (let i = 0; i < r.length; i += 2) {
        const x = X(r[i] / 10), y = Y(r[i + 1] / 10)
        if (!i || (coupe && Math.abs(r[i] - r[i - 2]) > 1800)) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      }
      if (!coupe) { ctx.closePath(); ctx.fill() }
      ctx.stroke()
    }
    // La nuit : un voile au-delà de la limite du jour.
    const nuit = A.terminateur(new Date(), 2)
    ctx.fillStyle = 'rgba(3,6,16,0.55)'
    ctx.beginPath()
    nuit.points.forEach(([lon, lat], i) => (i ? ctx.lineTo(X(lon), Y(lat)) : ctx.moveTo(X(lon), Y(lat))))
    const bord = nuit.nuitAuNord ? Y(90) : Y(-90)
    ctx.lineTo(X(180), bord); ctx.lineTo(X(-180), bord); ctx.closePath(); ctx.fill()
    // Le soleil au zénith
    ctx.fillStyle = 'rgba(255,209,102,0.9)'
    ctx.beginPath(); ctx.arc(X(nuit.lonSub), Y(nuit.latSub), H * 0.012, 0, Math.PI * 2); ctx.fill()
    // Le lieu choisi
    ctx.fillStyle = C.texte
    ctx.beginPath(); ctx.arc(X(LIEU.lon), Y(LIEU.lat), H * 0.006, 0, Math.PI * 2); ctx.fill()
    // Séismes (24 h) : des cercles dorés, plus grands pour les plus forts.
    const seismes = etat.seismes || []
    seismes.forEach((s) => {
      const r = H * 0.004 * Math.pow(1.7, s.m - 2.5) + H * 0.004
      const age = (Date.now() - s.t) / 86400000
      ctx.strokeStyle = `rgba(255,209,102,${(0.95 - 0.6 * age).toFixed(2)})`
      ctx.lineWidth = d.vue === 1 ? 3 : 2
      ctx.beginPath(); ctx.arc(X(s.lon), Y(s.lat), r, 0, Math.PI * 2); ctx.stroke()
    })
    // La Station spatiale et son trajet.
    const tr = etat.trajet
    if (tr.length > 1) {
      ctx.strokeStyle = 'rgba(79,209,255,0.7)'
      ctx.lineWidth = d.vue === 0 ? 3 : 2
      ctx.setLineDash([8, 8])
      ctx.beginPath()
      tr.forEach(([lat, lon], i) => {
        const saute = i && Math.abs(lon - tr[i - 1][1]) > 180
        if (!i || saute) ctx.moveTo(X(lon), Y(lat)); else ctx.lineTo(X(lon), Y(lat))
      })
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (etat.iss) {
      const x = X(etat.iss.lon), y = Y(etat.iss.lat)
      const halo = ctx.createRadialGradient(x, y, 0, x, y, H * 0.04)
      halo.addColorStop(0, 'rgba(79,209,255,0.6)'); halo.addColorStop(1, 'rgba(79,209,255,0)')
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, H * 0.04, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = C.cyan
      ctx.beginPath(); ctx.arc(x, y, H * 0.012, 0, Math.PI * 2); ctx.fill()
      ctx.textAlign = 'left'
      ctx.font = `600 ${H * 0.035}px ${SANS}`
      ctx.fillText('ISS', x + H * 0.02, y - H * 0.015)
    }
    ctx.restore()
    // Ce que dit la vue choisie.
    ctx.textAlign = 'left'
    const lignes = texteVue(d.vue)
    ctx.fillStyle = C.texte
    ctx.font = `${H * 0.045}px ${SANS}`
    const y0 = haut + lh + H * 0.075
    lignes.forEach((l, i) => ctx.fillText(l, m, y0 + i * H * 0.065, lw))
    // Les trois vues, en bas : la carte se touche pour passer à la suivante.
    const vues = ['Station spatiale', 'Séismes', 'Ciel de ' + LIEU.nom]
    ctx.font = `500 ${H * 0.038}px ${SANS}`
    ctx.textAlign = 'right'
    let x = W - m
    for (let i = vues.length - 1; i >= 0; i--) {
      const t = (i === d.vue ? '◉ ' : '○ ') + vues[i]
      ctx.fillStyle = i === d.vue ? C.cyan : C.doux
      ctx.fillText(t, x, H - m * 0.9)
      x -= ctx.measureText(t).width + H * 0.05
    }
    ctx.fillStyle = C.doux
    ctx.fillText('Touche la carte :', x, H - m * 0.9)
  }

  const fmtHeure = (dt) => (dt ? dt.toLocaleTimeString('fr-FR', { hour: 'numeric', minute: '2-digit', timeZone: LIEU.fuseau || 'Europe/Paris' }).replace(':', ' h ') : '—')
  const nombre = (n, dec) => n.toLocaleString('fr-FR', { maximumFractionDigits: dec || 0 })
  function ilYa(t) {
    const min = Math.round((Date.now() - t) / 60000)
    if (min < 60) return `il y a ${min} min`
    return `il y a ${Math.round(min / 60)} h`
  }
  function texteVue(vue) {
    if (vue === 0) {
      const i = etat.iss
      if (!i) return etat.echec.iss
        ? ['La position de la Station spatiale n’est pas disponible pour l’instant.', 'On réessaie toutes les quelques secondes.']
        : ['La position de la Station spatiale arrive…', 'Elle fait le tour de la Terre en 92 minutes.']
      const ou = surTerre(i.lat, i.lon) ? 'des terres' : 'l’océan'
      const lat = `${nombre(Math.abs(i.lat))}° ${i.lat >= 0 ? 'N' : 'S'}`
      const lon = `${nombre(Math.abs(i.lon))}° ${i.lon >= 0 ? 'E' : 'O'}`
      return [
        `La Station spatiale passe au-dessus de ${ou} (${lat}, ${lon}), à ${nombre(i.altitude)} km d’altitude.`,
        `Elle file à ${nombre(Math.round(i.vitesse / 100) * 100)} km/h : un tour de la Terre en 92 minutes, 16 levers de soleil par jour.`,
      ]
    }
    if (vue === 1) {
      const s = etat.seismes
      if (!s) return etat.echec.seismes
        ? ['Les séismes ne sont pas disponibles pour l’instant.', 'Source : USGS. On réessaie dans quelques minutes.']
        : ['Les séismes des dernières 24 heures arrivent…', 'Source : USGS, l’institut d’études géologiques des États-Unis.']
      const fort = s.slice().sort((a, b) => b.m - a.m)[0]
      return [
        `${s.length} séismes de magnitude 2,5 ou plus en 24 heures : la Terre bouge tous les jours, surtout autour du Pacifique.`,
        fort ? `Le plus fort : magnitude ${nombre(fort.m, 1)}, ${fort.lieu} (${ilYa(fort.t)}). Source : USGS.` : '',
      ]
    }
    const maintenant = new Date()
    const lc = A.leverCoucher(maintenant, LIEU.lat, LIEU.lon)
    const l = A.lune(maintenant, LIEU.lat, LIEU.lon)
    const m = etat.meteo
    return [
      `Lever du soleil à ${fmtHeure(lc.lever)}, coucher à ${fmtHeure(lc.coucher)}. Lune : ${A.nomPhase(l.phase)}, éclairée à ${Math.round(l.eclairee * 100)} %.`,
      m ? `À ${LIEU.nom} : ${nombre(m.temperature)} °C, ${m.mot}, vent ${nombre(m.vent)} km/h. Le ciel du Hub suit ce temps-là (Open-Meteo).`
        : etat.echec.meteo ? `La météo de ${LIEU.nom} n’est pas disponible pour l’instant.` : `La météo de ${LIEU.nom} arrive…`,
    ]
  }

  // Pose la carte dans l'Observatoire. Elle ne se met à jour que pendant qu'on la regarde.
  function carte(salleEl, outils, opts) {
    outils.DESSINS.terre = dessinerTerre
    const el = outils.plaque(salleEl, {
      w: 2.6, h: 1.46, dessin: 'terre', ppm: 720, donnees: { vue: 0 },
      position: opts.position, rotation: opts.rotation,
      clic: () => outils.maj(el, { vue: (el.donnees.vue + 1) % 3 }),
    })
    let minuteurs = []
    const redessiner = () => outils.maj(el, {})
    salleEl.addEventListener('entree-salle', () => {
      redessiner()
      if (!etat.trajet.length) lireTrajet().then(lireISS)
      else lireISS()
      if (!etat.seismes) lireSeismes()
      minuteurs = [
        setInterval(() => { if (!document.hidden) lireISS() }, 5000),
        setInterval(() => { if (!document.hidden) lireSeismes() }, 10 * 60000),
      ]
    })
    salleEl.addEventListener('sortie-salle', () => { minuteurs.forEach(clearInterval); minuteurs = [] })
    abonnes.add(() => { if (salle === 'observatoire') redessiner() })

    // Sous la carte : le lieu (la ville suivante à chaque appui), et une autre ville
    // par son nom, à taper (sur ordinateur ; au casque, la liste suffit).
    const libelle = () => '◎  Lieu : ' + LIEU.nom
    const lieuB = outils.plaque(salleEl, {
      w: 1.0, h: 0.22, dessin: 'bouton', donnees: { texte: libelle() }, position: '-0.55 0.86 -2.62', rotation: '-15 0 0',
      clic: () => { window.DIRECT.lieuSuivant(); outils.maj(lieuB, { texte: libelle() }) },
    })
    outils.plaque(salleEl, {
      w: 0.9, h: 0.22, dessin: 'bouton', donnees: { texte: 'Autre ville…' }, position: '0.5 0.86 -2.62', rotation: '-15 0 0',
      clic: () => demanderVille((l) => outils.maj(lieuB, { texte: l ? libelle() : '◎  Ville introuvable' })),
    })
    abonnes.add(() => { if (lieuB.donnees.texte !== libelle() && !/introuvable/.test(lieuB.donnees.texte)) outils.maj(lieuB, { texte: libelle() }) })
    return el
  }

  // Un petit champ en haut de l'écran pour taper une ville (hors VR seulement :
  // en mode immersif, le casque n'affiche pas les éléments de la page).
  let champVille = null
  function demanderVille(fini) {
    const scene = document.querySelector('a-scene')
    if (scene && scene.is('vr-mode')) { fini(LIEU); return }
    if (!champVille) {
      champVille = document.createElement('input')
      champVille.type = 'text'
      champVille.placeholder = 'Une ville, puis Entrée (Échap pour annuler)'
      champVille.maxLength = 80
      Object.assign(champVille.style, {
        position: 'fixed', left: '50%', transform: 'translateX(-50%)', top: '12px', zIndex: '10', width: '420px',
        font: '18px Inter, system-ui, sans-serif', padding: '8px 12px', borderRadius: '10px',
        background: 'rgba(18,26,50,0.92)', color: '#EAF0FA', border: '1px solid rgba(79,209,255,0.7)',
      })
      document.body.appendChild(champVille)
    }
    champVille.value = ''
    champVille.style.display = 'block'
    champVille.focus()
    champVille.onkeydown = async (ev) => {
      ev.stopPropagation()
      if (ev.key === 'Escape') { champVille.style.display = 'none'; return }
      if (ev.key !== 'Enter' || !champVille.value.trim()) return
      const l = await chercherLieu(champVille.value)
      champVille.style.display = 'none'
      fini(l)
    }
  }

  window.DIRECT = {
    installerCiel,
    carte,
    etat,
    surTerre,
    motMeteo,
    LIEUX,
    lieu: () => LIEU,
    choisirLieu,
    chercherLieu,
    // Lieu suivant dans la liste (après une ville cherchée : on repart du début).
    lieuSuivant() {
      const i = LIEUX.findIndex((l) => l.nom === LIEU.nom)
      return choisirLieu(LIEUX[(i + 1) % LIEUX.length])
    },
    // Le Hub prévient à chaque changement de salle.
    salle(id) {
      salle = id
      if (groupeCiel) groupeCiel.visible = !SANS_CIEL.includes(id)
      majMeteo()
    },
  }
})()
