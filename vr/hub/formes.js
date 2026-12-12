/* Correction automatique des traits de l'atelier BD.
 *
 * Inspirée des logiciels de dessin qui « redressent » un geste : on trace à main
 * levée, et si le trait ressemble à une droite, un cercle (une ellipse), un
 * rectangle ou un triangle, il devient cette forme, nette. Sinon il reste tel
 * quel (lissé à l'encrage). Fonctions pures, testées dans tests/unit/formes.spec.ts.
 *
 * Un trait : une liste de points [x, y] en pixels de la toile.
 */
;(function (racine) {
  'use strict'

  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

  function longueur(pts) {
    let l = 0
    for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1], pts[i])
    return l
  }

  // Distance d'un point à la droite (a, b).
  function ecartDroite(p, a, b) {
    const l = dist(a, b)
    if (l < 1e-9) return dist(p, a)
    return Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / l
  }

  // Ramer-Douglas-Peucker : les sommets qui comptent.
  function simplifier(pts, eps) {
    if (pts.length < 3) return pts.slice()
    let max = 0
    let k = 0
    for (let i = 1; i < pts.length - 1; i++) {
      const d = ecartDroite(pts[i], pts[0], pts[pts.length - 1])
      if (d > max) { max = d; k = i }
    }
    if (max <= eps) return [pts[0], pts[pts.length - 1]]
    const g = simplifier(pts.slice(0, k + 1), eps)
    const d = simplifier(pts.slice(k), eps)
    return g.slice(0, -1).concat(d)
  }

  function boite(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    return { x0, y0, x1, y1, diag: Math.hypot(x1 - x0, y1 - y0) }
  }

  // Une ellipse par les moments : centre, axes et angle ; puis l'écart moyen des
  // points à cette ellipse (0 : parfaite).
  function ellipse(pts) {
    const n = pts.length
    let cx = 0, cy = 0
    for (const [x, y] of pts) { cx += x; cy += y }
    cx /= n; cy /= n
    let sxx = 0, syy = 0, sxy = 0
    for (const [x, y] of pts) { sxx += (x - cx) ** 2; syy += (y - cy) ** 2; sxy += (x - cx) * (y - cy) }
    sxx /= n; syy /= n; sxy /= n
    const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy)
    const c = Math.cos(angle), s = Math.sin(angle)
    // Pour une ellipse parcourue uniformément, la variance le long d'un axe vaut r² / 2.
    let vu = 0, vv = 0
    for (const [x, y] of pts) {
      const u = (x - cx) * c + (y - cy) * s
      const v = -(x - cx) * s + (y - cy) * c
      vu += u * u; vv += v * v
    }
    const rx = Math.sqrt((2 * vu) / n)
    const ry = Math.sqrt((2 * vv) / n)
    if (rx < 1 || ry < 1) return null
    let ecart = 0
    for (const [x, y] of pts) {
      const u = (x - cx) * c + (y - cy) * s
      const v = -(x - cx) * s + (y - cy) * c
      ecart += Math.abs(Math.hypot(u / rx, v / ry) - 1)
    }
    return { cx, cy, rx, ry, angle, ecart: ecart / n }
  }

  // Les angles d'un polygone fermé, en degrés.
  function angles(sommets) {
    const n = sommets.length
    return sommets.map((p, i) => {
      const a = sommets[(i - 1 + n) % n]
      const b = sommets[(i + 1) % n]
      const v1 = [a[0] - p[0], a[1] - p[1]]
      const v2 = [b[0] - p[0], b[1] - p[1]]
      const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1)
      return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
    })
  }

  // Reconnaît la forme d'un trait. Renvoie null (on garde le trait) ou :
  // { type: 'ligne', a, b } | { type: 'ellipse', cx, cy, rx, ry, angle }
  // | { type: 'rectangle', sommets } | { type: 'triangle', sommets }
  function reconnaitre(pts) {
    if (!pts || pts.length < 4) return null
    const l = longueur(pts)
    const b = boite(pts)
    if (l < 40 || b.diag < 30) return null
    const premier = pts[0]
    const dernier = pts[pts.length - 1]

    // Une droite : aucun point ne s'écarte beaucoup du segment premier → dernier.
    const corde = dist(premier, dernier)
    if (corde > 0.85 * l) {
      let max = 0
      for (const p of pts) max = Math.max(max, ecartDroite(p, premier, dernier))
      if (max < Math.max(6, corde * 0.06)) return { type: 'ligne', a: premier, b: dernier }
    }

    // Les formes fermées : le trait revient près de son départ.
    if (corde > Math.max(0.25 * b.diag, 40)) return null
    const ferme = pts.concat([premier])

    // Un polygone d'abord (ses coins sont nets), puis une ellipse.
    const eps = b.diag * 0.07
    let sommets = simplifier(ferme, eps).slice(0, -1)
    // Fusionne les sommets trop proches (le début et la fin du trait).
    sommets = sommets.filter((p, i) => i === 0 || dist(p, sommets[i - 1]) > b.diag * 0.12)
    if (sommets.length > 2 && dist(sommets[0], sommets[sommets.length - 1]) < b.diag * 0.12) sommets.pop()
    const angs = sommets.length >= 3 ? angles(sommets) : []
    if (sommets.length === 4 && angs.every((a) => a > 55 && a < 125)) {
      return { type: 'rectangle', sommets: equerre(sommets) }
    }
    if (sommets.length === 3 && angs.every((a) => a > 20)) {
      return { type: 'triangle', sommets }
    }
    const e = ellipse(pts)
    if (e && e.ecart < 0.12) {
      // Presque ronde : un cercle.
      if (Math.abs(e.rx - e.ry) < 0.12 * Math.max(e.rx, e.ry)) {
        const r = (e.rx + e.ry) / 2
        return { type: 'ellipse', cx: e.cx, cy: e.cy, rx: r, ry: r, angle: 0 }
      }
      return { type: 'ellipse', cx: e.cx, cy: e.cy, rx: e.rx, ry: e.ry, angle: e.angle }
    }
    return null
  }

  // Un quadrilatère presque droit devient un vrai rectangle, de même centre et
  // de même orientation moyenne (droit si on l'a tracé à peu près droit).
  function equerre(s) {
    const cx = s.reduce((t, p) => t + p[0], 0) / 4
    const cy = s.reduce((t, p) => t + p[1], 0) / 4
    // Orientation : moyenne des côtés, ramenée à [-45°, 45°].
    let somme = 0
    for (let i = 0; i < 4; i++) {
      const a = s[i], b = s[(i + 1) % 4]
      let t = Math.atan2(b[1] - a[1], b[0] - a[0])
      while (t > Math.PI / 4) t -= Math.PI / 2
      while (t < -Math.PI / 4) t += Math.PI / 2
      somme += t
    }
    let angle = somme / 4
    if (Math.abs(angle) < (8 * Math.PI) / 180) angle = 0 // presque droit : droit
    const c = Math.cos(angle), sn = Math.sin(angle)
    let mu = 0, mv = 0
    for (const [x, y] of s) {
      mu = Math.max(mu, Math.abs((x - cx) * c + (y - cy) * sn))
      mv = Math.max(mv, Math.abs(-(x - cx) * sn + (y - cy) * c))
    }
    // Demi-côtés : la moyenne des coins, pas le plus éloigné.
    let su = 0, sv = 0
    for (const [x, y] of s) {
      su += Math.abs((x - cx) * c + (y - cy) * sn)
      sv += Math.abs(-(x - cx) * sn + (y - cy) * c)
    }
    const hu = su / 4, hv = sv / 4
    return [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]].map(([u, v]) => [cx + u * c - v * sn, cy + u * sn + v * c])
  }

  // Dessine une forme sur un contexte 2D, d'un trait rond.
  function tracer(ctx, f, px, couleur) {
    ctx.save()
    ctx.strokeStyle = couleur
    ctx.lineWidth = px
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    if (f.type === 'ligne') {
      ctx.moveTo(f.a[0], f.a[1]); ctx.lineTo(f.b[0], f.b[1])
    } else if (f.type === 'ellipse') {
      ctx.ellipse(f.cx, f.cy, Math.max(1, f.rx), Math.max(1, f.ry), f.angle || 0, 0, Math.PI * 2)
    } else if (f.sommets) {
      f.sommets.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])))
      ctx.closePath()
    }
    ctx.stroke()
    ctx.restore()
  }

  // Les formes des outils Ligne, Rectangle, Ellipse : d'un coin (a) à l'autre (b).
  function formeOutil(outil, a, b) {
    if (outil === 'ligne') return { type: 'ligne', a, b }
    if (outil === 'rectangle') return { type: 'rectangle', sommets: [a, [b[0], a[1]], b, [a[0], b[1]]] }
    if (outil === 'ellipse') {
      return { type: 'ellipse', cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, rx: Math.abs(b[0] - a[0]) / 2, ry: Math.abs(b[1] - a[1]) / 2, angle: 0 }
    }
    return null
  }

  racine.FORMES = { reconnaitre, tracer, formeOutil, simplifier, longueur }
})(typeof window !== 'undefined' ? window : globalThis)
