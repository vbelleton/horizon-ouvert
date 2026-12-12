/* Le soleil et la lune, vrais, calculés dans le navigateur (aucun réseau).
 *
 * Formules de faible précision (environ un degré), largement suffisantes pour
 * poser le soleil et la lune au bon endroit du ciel du Hub et dessiner la limite
 * du jour et de la nuit sur la carte de l'Observatoire. Fonctions pures, testées
 * dans tests/unit/astres.spec.ts.
 *
 * Angles en degrés. Azimut compté depuis le nord, vers l'est (90 = est, 180 = sud).
 */
(function (racine) {
  const RAD = Math.PI / 180
  const sin = (d) => Math.sin(d * RAD)
  const cos = (d) => Math.cos(d * RAD)
  const tan = (d) => Math.tan(d * RAD)
  const deg = (r) => r / RAD
  const norm = (d) => ((d % 360) + 360) % 360

  // Jours depuis J2000.0 (1er janvier 2000, 12 h TT ; la différence avec UTC est négligeable ici).
  const jours = (date) => date.getTime() / 86400000 - 10957.5

  // Temps sidéral de Greenwich, en degrés.
  const sideral = (d) => norm(280.46061837 + 360.98564736629 * d)

  // Équatorial (ascension droite, déclinaison) vers horizontal, pour un lieu.
  function horizontal(ra, dec, d, lat, lon) {
    const h = norm(sideral(d) + lon - ra) // angle horaire
    const el = deg(Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(h)))
    const az = norm(deg(Math.atan2(-sin(h) * cos(dec), cos(lat) * sin(dec) - sin(lat) * cos(dec) * cos(h))))
    return { elevation: el, azimut: az }
  }

  // Écliptique vers équatorial.
  function equatorial(lonE, latE, d) {
    const e = 23.439 - 0.0000004 * d // obliquité
    const ra = norm(deg(Math.atan2(sin(lonE) * cos(e) - tan(latE) * sin(e), cos(lonE))))
    const dec = deg(Math.asin(sin(latE) * cos(e) + cos(latE) * sin(e) * sin(lonE)))
    return { ra, dec }
  }

  // Le soleil : position dans le ciel d'un lieu, et point de la Terre où il est au zénith.
  function soleil(date, lat, lon) {
    const d = jours(date)
    const g = norm(357.529 + 0.98560028 * d)
    const q = norm(280.459 + 0.98564736 * d)
    const L = norm(q + 1.915 * sin(g) + 0.020 * sin(2 * g))
    const { ra, dec } = equatorial(L, 0, d)
    // Point subsolaire : latitude = déclinaison, longitude là où l'angle horaire est nul.
    let lonSub = norm(ra - sideral(d))
    if (lonSub > 180) lonSub -= 360
    return { ...horizontal(ra, dec, d, lat, lon), dec, lonSub }
  }

  // La lune : position, et phase (0 nouvelle lune, 0,5 pleine lune) et fraction éclairée.
  function lune(date, lat, lon) {
    const d = jours(date)
    const Lp = norm(218.316 + 13.176396 * d) // longitude moyenne
    const M = norm(134.963 + 13.064993 * d) // anomalie moyenne
    const F = norm(93.272 + 13.22935 * d) // argument de latitude
    const D = norm(297.850 + 12.190749 * d) // élongation moyenne
    const Ms = norm(357.529 + 0.98560028 * d)
    const lonE = norm(Lp + 6.289 * sin(M) + 1.274 * sin(2 * D - M) + 0.658 * sin(2 * D) + 0.214 * sin(2 * M) - 0.186 * sin(Ms) - 0.114 * sin(2 * F))
    const latE = 5.128 * sin(F)
    const { ra, dec } = equatorial(lonE, latE, d)
    const s = soleil(date, lat, lon)
    const lonSoleil = norm(280.459 + 0.98564736 * d + 1.915 * sin(Ms))
    const elong = norm(lonE - lonSoleil)
    return { ...horizontal(ra, dec, d, lat, lon), phase: elong / 360, eclairee: (1 - cos(elong)) / 2, soleil: s }
  }

  // Le nom de la phase, en français.
  function nomPhase(phase) {
    const p = norm(phase * 360)
    if (p < 12 || p >= 348) return 'nouvelle lune'
    if (p < 80) return 'premier croissant'
    if (p < 100) return 'premier quartier'
    if (p < 168) return 'lune gibbeuse croissante'
    if (p < 192) return 'pleine lune'
    if (p < 260) return 'lune gibbeuse décroissante'
    if (p < 280) return 'dernier quartier'
    return 'dernier croissant'
  }

  // Lever et coucher du soleil du jour local qui contient `date` (minuit à minuit,
  // selon l'horloge de l'appareil). Recherche minute par minute puis affinage.
  // Renvoie des Date, ou null (nuit polaire, jour polaire).
  function leverCoucher(date, lat, lon) {
    const debut = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    const seuil = -0.833 // réfraction et rayon du disque
    const el = (t) => soleil(new Date(t), lat, lon).elevation - seuil
    let lever = null
    let coucher = null
    const pas = 10 * 60000
    for (let t = debut.getTime(); t < debut.getTime() + 86400000; t += pas) {
      const a = el(t)
      const b = el(t + pas)
      if (a < 0 && b >= 0 && !lever) lever = affiner(el, t, t + pas)
      if (a >= 0 && b < 0 && !coucher) coucher = affiner(el, t, t + pas)
    }
    return { lever: lever && new Date(lever), coucher: coucher && new Date(coucher) }
  }
  function affiner(f, a, b) {
    for (let i = 0; i < 20; i++) {
      const m = (a + b) / 2
      if ((f(a) < 0) === (f(m) < 0)) a = m
      else b = m
    }
    return Math.round((a + b) / 2)
  }

  // La limite du jour et de la nuit sur une carte : pour chaque longitude, la latitude
  // où le soleil est à l'horizon. `nuitAuNord` dit de quel côté de cette ligne est la nuit.
  function terminateur(date, pas) {
    const s = soleil(date, 0, 0)
    const dec = Math.abs(s.dec) < 0.01 ? 0.01 : s.dec
    const points = []
    for (let lon = -180; lon <= 180; lon += pas || 2) {
      const lat = deg(Math.atan(-cos(lon - s.lonSub) / tan(dec)))
      points.push([lon, lat])
    }
    return { points, nuitAuNord: dec < 0, lonSub: s.lonSub, latSub: s.dec }
  }

  racine.ASTRES = { soleil, lune, nomPhase, leverCoucher, terminateur }
})(typeof window !== 'undefined' ? window : globalThis)
