/* Le thème du Hub : la direction artistique d'Horizon Ouvert, en un seul endroit.
 *
 * Bleu nuit très sombre, verre dépoli, accents cyan et dorés doux, Inter, calme.
 * Deux accents, deux sens :
 *   - le cyan, c'est « ce qui se touche » (boutons, portails, rayon de la manette) ;
 *   - l'or, c'est « ce qui compte » (titres, rubriques, ce qui demande le regard).
 * Jamais de rouge : une erreur n'est pas une faute.
 *
 * Chargé avant hub.js, qui lit window.HUB_THEME.
 */
(function () {
  'use strict'

  const C = {
    nuit: '#0B1020',
    ardoise: '#18213A', // sols
    ardoiseClaire: '#1C2540',
    cyan: '#4FD1FF',
    or: '#FFD166',
    texte: '#EAF0FA',
    clair: '#C9D3E6', // textes longs (explications, articles)
    doux: '#AAB5CA', // sous-titres, sources : assez clair pour se lire en périphérie
    eteint: '#56607A',
    juste: '#4FD1FF', // « juste » se dit en cyan, calmement
    trait: '#C9D3E6', // figures de géométrie
  }

  // Inter partout (chargée depuis Google Fonts) ; SF Pro sur les appareils Apple
  // si Inter n'arrive pas ; sinon la police du système.
  const SANS = 'Inter, "SF Pro Display", -apple-system, system-ui, "Segoe UI", Roboto, sans-serif'

  // "#4FD1FF" + 0.3 → "rgba(79,209,255,0.3)"
  function alpha(hex, a) {
    const n = parseInt(hex.slice(1), 16)
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
  }

  function chemin(ctx, x, y, w, h, r) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }

  // Un panneau de verre dépoli : un voile bleu nuit translucide, un reflet doux
  // en haut, un liseré fin. `accent` (cyan pour ce qui se touche) colore le liseré.
  // `dense` rend le verre plus opaque, pour les longs textes à lire.
  function verre(ctx, x, y, w, h, r, opts) {
    const o = opts || {}
    ctx.save()
    chemin(ctx, x, y, w, h, r)
    ctx.fillStyle = o.dense ? 'rgba(14,20,40,0.9)' : o.leger ? 'rgba(20,28,52,0.38)' : 'rgba(18,26,50,0.68)'
    ctx.fill()
    // Reflet : la lumière vient d'en haut.
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, 'rgba(255,255,255,0.10)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.03)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fill()
    // Liseré.
    ctx.lineWidth = o.accent ? 3 : 2
    ctx.strokeStyle = o.accent ? alpha(o.accent, 0.75) : 'rgba(234,240,250,0.16)'
    ctx.stroke()
    // Filet de lumière sur le bord haut.
    const l = ctx.createLinearGradient(x, 0, x + w, 0)
    l.addColorStop(0, 'rgba(255,255,255,0)')
    l.addColorStop(0.5, 'rgba(255,255,255,0.28)')
    l.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.strokeStyle = l
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x + r, y + 2)
    ctx.lineTo(x + w - r, y + 2)
    ctx.stroke()
    ctx.restore()
  }

  // Un intitulé en petites capitales espacées (si le navigateur sait espacer).
  function capitales(ctx, texte, x, y) {
    const avant = ctx.letterSpacing
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0.12em'
    ctx.fillText(String(texte || '').toUpperCase(), x, y)
    if ('letterSpacing' in ctx) ctx.letterSpacing = avant || '0px'
  }

  // Ciels : bleu nuit en haut et en bas, un horizon à peine lumineux dont la
  // teinte change d'une salle à l'autre. Pas de couleurs vives.
  function horizon(lueur, force) {
    const k = force == null ? 1 : force
    return [
      [0, '#04060D'],
      [0.3, '#0B1020'],
      [0.44, '#121B34'],
      [0.49, alpha(lueur, 0.35 * k)],
      [0.5, alpha(lueur, 0.6 * k)],
      [0.505, '#141C33'],
      [0.6, '#0B1020'],
      [1, '#04060D'],
    ]
  }
  const CIELS = {
    hub: horizon('#4FD1FF', 0.7),
    actualites: horizon('#7FCBEA', 0.9),
    apprendre: horizon('#FFD166', 0.6),
    exercer: horizon('#4FD1FF', 0.55),
    classe: [[0, '#0B1020'], [1, '#070A15']],
    gare: horizon('#FFD166', 0.45),
    observatoire: horizon('#3F8FD8', 0.5),
    silence: [[0, '#04060D'], [0.5, '#101A33'], [1, '#04060D']],
    domaines: horizon('#9DB4FF', 0.45),
    cap: horizon('#FFD166', 0.75),
    test: horizon('#4FD1FF', 0.4),
    entrainement: horizon('#FFD166', 0.4),
    patrimoine: horizon('#4FD1FF', 0.35),
    dessin: horizon('#4FD1FF', 0.3),
  }
  // Les fonds peints sont posés sur un ciel bleu nuit : on mélange les couleurs
  // translucides avec #0B1020 pour que le dégradé reste opaque.
  for (const id of Object.keys(CIELS)) {
    CIELS[id] = CIELS[id].map(([p, col]) => [p, opaque(col)])
  }
  function opaque(col) {
    const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(col)
    if (!m) return col
    const a = Number(m[4])
    const fond = [11, 16, 32]
    const v = [1, 2, 3].map((i, j) => Math.round(Number(m[i]) * a + fond[j] * (1 - a)))
    return `rgb(${v.join(',')})`
  }

  // Couleurs des objets en volume : sombres et mats, quelques filets lumineux.
  const VOLUMES = {
    lumiereAmbiante: '#C8D6F0',
    lumiereDouce: '#FFE9C2',
    sol: C.ardoise,
    rambarde: '#3A4664',
    // Une classe
    classeSol: '#1A2238',
    classeMur: '#2A3554',
    classePlafond: '#1C2540',
    classeTablette: '#8A7448',
    classeBureau: '#34405F',
    classeFenetre: '#2E6F8E',
    // Une gare
    quai: '#1A2238',
    quaiBord: '#8A7448',
    voie: '#1C2540',
    auvent: '#10172A',
    pilier: '#2A3554',
    banc: '#222C46',
    // Le Cap
    rocher: '#161E34',
    mat: '#3A4664',
    // Silence et salle test
    sphere: '#BFE9FF',
    sphereLueur: '#4FD1FF',
  }

  // Les toiles sont dessinées une seule fois : il faut attendre la police avant
  // de construire les salles. Au plus 2,5 s, puis on continue sans elle.
  function polices() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve()
    const charge = Promise.all(['400', '500', '600', '700'].map((p) => document.fonts.load(`${p} 32px Inter`))).catch(() => {})
    return Promise.race([charge, new Promise((ok) => setTimeout(ok, 2500))])
  }

  window.HUB_THEME = { C, SANS, alpha, chemin, verre, capitales, CIELS, VOLUMES, polices }
})()
