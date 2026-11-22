/* Exercices sans fin de la salle « S'exercer » : calcul, maths du collège,
 * géométrie, raisonnement.
 *
 * Rien n'est écrit à l'avance : chaque compétence a un générateur qui tire
 * des nombres au hasard, calcule la réponse juste, fabrique trois réponses
 * fausses plausibles (les erreurs qu'on fait vraiment : oublier la retenue,
 * calculer de gauche à droite, ajouter les dénominateurs…) et écrit la
 * méthode. C'est la méthode, montrée après chaque réponse, qui fait apprendre.
 *
 * Chaque compétence a 5 paliers. generer(id, palier) renvoie :
 *   { q, r: [juste, faux, faux, faux], e, fig?, c, n }
 * q = la question, r[0] = la réponse juste (l'ordre est mélangé à l'affichage),
 * e = la méthode, fig = une figure à dessiner (géométrie), c = compétence, n = palier.
 *
 * Fichier sans dépendance, chargé tel quel par le Hub et par les tests unitaires.
 */
;(function (racine) {
  'use strict'

  // ---- Outils ------------------------------------------------------------------

  // Écriture française : virgule décimale, espace fine entre les milliers, vrai signe moins.
  function fmt(x) {
    let v = Math.round(x * 100) / 100
    if (Object.is(v, -0)) v = 0
    const neg = v < 0
    const [e, d] = Math.abs(v).toString().split('.')
    return (neg ? '−' : '') + e.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + d : '')
  }
  // Un relatif dans une expression : entre parenthèses s'il est négatif.
  const rel = (x) => (x < 0 ? `(${fmt(x)})` : fmt(x))
  const EXP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }
  const exposant = (n) => String(n).split('').map((ch) => EXP[ch] || ch).join('')
  const pgcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1 }
  function frac(n, d) {
    if (d < 0) { n = -n; d = -d }
    const g = pgcd(n, d)
    n /= g; d /= g
    return d === 1 ? fmt(n) : `${fmt(n)}/${d}`
  }
  const heures = (min) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`
  // Des euros : deux décimales dès qu'il y a des centimes (7,20 €, pas 7,2 €).
  const eur = (x) => (Number.isInteger(Math.round(x * 100) / 100) ? fmt(x) : fmt(x).replace(/,(\d)$/, ',$10'))
  // Les grands nombres écrits dans les phrases : 6724 devient 6 724.
  const grouper = (t) => t.replace(/(^|[^\d,])(\d{4,})(?!\d)/g, (_, av, n) => av + n.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f'))

  function outils(alea) {
    const ent = (a, b) => a + Math.floor(alea() * (b - a + 1))
    const choisir = (l) => l[Math.floor(alea() * l.length)]
    const pile = () => alea() < 0.5
    return { ent, choisir, pile }
  }

  // Quatre propositions distinctes : la juste, puis les erreurs plausibles,
  // puis, s'il en manque, des voisines de la juste.
  function propositions(juste, erreurs, voisines) {
    const r = [juste]
    for (const x of erreurs) if (x != null && x !== '' && !r.includes(x) && r.length < 4) r.push(x)
    for (const x of voisines || []) if (x != null && !r.includes(x) && r.length < 4) r.push(x)
    return r
  }
  // Pour une réponse numérique : formate tout et complète avec des voisines.
  function nombres(juste, erreurs, unite) {
    const u = unite ? (unite === '°' ? '°' : ' ' + unite) : ''
    const f = unite === '€' ? eur : fmt
    const pas = Math.abs(juste) >= 100 ? 10 : 1
    // Une longueur, un prix, une durée ne sont jamais nuls ni négatifs : pas de leurre absurde.
    const plausible = (x) => Number.isFinite(x) && (!unite || juste <= 0 || x > 0)
    const voisines = [juste + pas, juste - pas, juste + 2 * pas, juste - 2 * pas, juste + 3 * pas].filter(plausible).map((x) => f(x) + u)
    return propositions(f(juste) + u, erreurs.filter(plausible).map((x) => f(x) + u), voisines)
  }

  // ---- Calcul ------------------------------------------------------------------

  // L'astuce qui rend chaque table facile, avec les nombres de la question.
  function astuce(a, b) {
    const p = a * b
    switch (a) {
      case 2: return `× 2, c’est doubler : ${b} + ${b} = ${p}.`
      case 3: return `× 3 : ${b} + ${b} + ${b} = ${p}, ou le double plus une fois : ${2 * b} + ${b} = ${p}.`
      case 4: return `× 4, c’est doubler deux fois : ${b} → ${2 * b} → ${p}.`
      case 5: return `× 5, c’est la moitié de × 10 : ${b} × 10 = ${10 * b}, la moitié fait ${p}.`
      case 6: return `× 6 = × 5 + une fois : ${5 * b} + ${b} = ${p}.`
      case 7: return `× 7 = × 5 + × 2 : ${5 * b} + ${2 * b} = ${p}.`
      case 8: return `× 8, c’est doubler trois fois : ${b} → ${2 * b} → ${4 * b} → ${p}.`
      case 9: return `× 9 = × 10 − une fois : ${10 * b} − ${b} = ${p}.`
      case 10: return `× 10 : on ajoute un zéro, ${b} devient ${p}.`
      case 11: return `× 11 = × 10 + une fois : ${10 * b} + ${b} = ${p}.`
      case 12: return `× 12 = × 10 + × 2 : ${10 * b} + ${2 * b} = ${p}.`
      case 15: return `× 15 = × 10 + sa moitié : ${10 * b} + ${5 * b} = ${p}.`
      case 25: return `× 25 = × 100 puis diviser par 4 : ${100 * b} ÷ 4 = ${p}.`
      default: return `${a} × ${b} = ${p}.`
    }
  }

  function tables(n, A) {
    const listes = [[2, 5, 10], [3, 4, 2, 5], [6, 7, 8, 9], [3, 4, 6, 7, 8, 9], [11, 12, 15, 25]]
    const a = A.choisir(listes[n - 1])
    const b = A.ent(n >= 3 ? 3 : 2, n >= 3 ? 9 : 10)
    const p = a * b
    if (n === 4) {
      if (A.pile()) {
        return { q: `${p} ÷ ${a} = ?`, r: nombres(b, [b + 1, b - 1, a + 1, p - a]),
          e: `Diviser, c’est chercher le facteur qui manque : ${a} × ? = ${p}. ${astuce(a, b)} Donc ${p} ÷ ${a} = ${b}.` }
      }
      return { q: `${a} × ? = ${p}`, r: nombres(b, [b + 1, b - 1, p - a, b + 2]),
        e: `On cherche combien de fois ${a} il y a dans ${p}. ${astuce(a, b)} Donc c’est ${b}.` }
    }
    const [x, y] = A.pile() ? [a, b] : [b, a]
    return { q: `${x} × ${y} = ?`, r: nombres(p, [a * (b + 1), a * (b - 1), (a + 1) * b, (a - 1) * b]),
      e: astuce(a, b) + (x !== a ? ` (L’ordre ne change rien : ${x} × ${y} = ${y} × ${x}.)` : '') }
  }

  function mental(n, A) {
    if (n === 1) {
      const a = A.ent(1, 8) * 10 + A.ent(3, 9)
      const u = a % 10
      const b = A.ent(10 - u, 9)
      const s = a + b
      const comp = 10 - u
      return { q: `${a} + ${b} = ?`, r: nombres(s, [s - 10, s + 10, s - 1]),
        e: `On passe par la dizaine : ${a} + ${comp} = ${a + comp}, puis il reste ${b - comp} : ${a + comp} + ${b - comp} = ${s}.` }
    }
    if (n === 2 || (n === 4 && A.pile())) {
      const grand = n === 4
      const a = grand ? A.ent(120, 880) : A.ent(15, 79)
      const b = grand ? A.ent(115, 990 - a) : A.ent(13, 99 - a)
      // Des unités qui débordent : c'est là qu'on oublie la retenue.
      if (a % 10 === 0 || b % 10 === 0 || (a % 10) + (b % 10) < 10) return mental(n, A)
      const s = a + b
      const dz = b - (b % 10)
      return { q: `${a} + ${b} = ?`, r: nombres(s, [s - 10, s + 10, grand ? s + 100 : s + 1]),
        e: `On découpe le deuxième nombre : ${a} + ${dz} = ${a + dz}, puis + ${b % 10} = ${s}. (Oublier la retenue donne ${s - 10}.)` }
    }
    if (n === 3 || n === 4) {
      const grand = n === 4
      const a = grand ? A.ent(300, 950) : A.ent(41, 99)
      const b = grand ? A.ent(110, a - 50) : A.ent(12, a - 11)
      if (b % 10 === 0) return mental(n, A)
      const d = a - b
      const dz = b - (b % 10)
      // L'erreur classique : soustraire le plus petit chiffre du plus grand, colonne par colonne.
      const colonnes = Number(String(a).split('').map((ch, i) => Math.abs(Number(ch) - Number(String(b).padStart(String(a).length, '0')[i]))).join(''))
      return { q: `${a} − ${b} = ?`, r: nombres(d, [colonnes, d + 10, d - 10, d + 1]),
        e: `On enlève les dizaines puis les unités : ${a} − ${dz} = ${a - dz}, puis − ${b % 10} = ${d}. Vérification : ${d} + ${b} = ${a}.` }
    }
    // Palier 5 : compléments à 1 000, ou décimaux.
    if (A.pile()) {
      const b = A.ent(101, 989)
      const d = 1000 - b
      const d1 = (10 - (b % 10)) % 10
      const b1 = b + d1
      const d2 = (100 - (b1 % 100)) % 100
      const b2 = b1 + d2
      return { q: `1 000 − ${b} = ?`, r: nombres(d, [d + 10, d - 10, 1000 - d - 1]),
        e: `On compte ce qui manque, par sauts : ${b} + ${d1} = ${b1}, + ${d2} = ${b2}, + ${1000 - b2} = 1 000. Au total ${d1} + ${d2} + ${1000 - b2} = ${d}.` }
    }
    const a = A.ent(11, 79) / 4
    const b = A.ent(3, 39) / 2
    const s = a + b
    return { q: `${fmt(a)} + ${fmt(b)} = ?`, r: nombres(s, [Math.floor(a) + Math.floor(b) + ((a % 1) + (b % 1)) / 10, s + 1, s - 0.5]),
      e: `On aligne les virgules : partie entière d’abord, ${Math.floor(a)} + ${Math.floor(b)} = ${Math.floor(a) + Math.floor(b)}, puis les décimales, ${fmt(a % 1)} + ${fmt(b % 1)} = ${fmt((a % 1) + (b % 1))}. Total : ${fmt(s)}.` }
  }

  function multiplier(n, A) {
    if (n === 1) {
      const p = A.choisir([10, 100, 1000])
      const x = A.pile() ? A.ent(3, 99) : A.ent(11, 99) / 10
      const r = x * p
      return { q: `${fmt(x)} × ${fmt(p)} = ?`, r: nombres(r, [r / 10, r * 10, x * 10 === r ? r * 100 : x + p]),
        e: `× ${fmt(p)} : chaque chiffre prend ${String(p).length - 1} rang${p > 10 ? 's' : ''} de plus vers la gauche (la virgule se déplace d’autant vers la droite). ${fmt(x)} devient ${fmt(r)}.` }
    }
    if (n === 2) {
      const a = A.ent(12, 49)
      const b = A.ent(3, 9)
      const dz = a - (a % 10)
      const r = a * b
      return { q: `${a} × ${b} = ?`, r: nombres(r, [dz * b + (a % 10), r + 10, r - b, (a % 10) * b + dz]),
        e: `On découpe : ${a} = ${dz} + ${a % 10}. ${dz} × ${b} = ${dz * b} et ${a % 10} × ${b} = ${(a % 10) * b}. Total : ${r}.` }
    }
    if (n === 3) {
      const k = A.choisir([11, 25, 50, 99])
      const a = k === 99 ? A.ent(3, 12) : k === 11 ? A.ent(12, 81) : A.ent(4, 24) * 2
      const r = a * k
      const e = {
        11: `× 11 = × 10 + une fois : ${10 * a} + ${a} = ${r}.`,
        25: `× 25 = × 100 puis ÷ 4 : ${100 * a} ÷ 4 = ${r}.`,
        50: `× 50 = × 100 puis la moitié : ${100 * a} ÷ 2 = ${r}.`,
        99: `× 99 = × 100 − une fois : ${100 * a} − ${a} = ${r}.`,
      }[k]
      return { q: `${a} × ${k} = ?`, r: nombres(r, [r + a, r - a, r * 10, r + 10]), e }
    }
    if (n === 4) {
      const a = A.ent(12, 29)
      const b = A.ent(12, 19)
      const r = a * b
      return { q: `${a} × ${b} = ?`, r: nombres(r, [a * 10 + a * (b - 10) - 10, r + 10, r - a, a * b + b]),
        e: `On découpe le second : ${b} = 10 + ${b - 10}. ${a} × 10 = ${a * 10} et ${a} × ${b - 10} = ${a * (b - 10)}. Total : ${r}.` }
    }
    const type = A.choisir(['petits', 'moitie', 'dixieme'])
    if (type === 'petits') {
      const a = A.ent(2, 9)
      const b = A.ent(2, 9)
      const r = (a * b) / 100
      return { q: `${fmt(a / 10)} × ${fmt(b / 10)} = ?`, r: nombres(r, [r * 10, (a * b) / 10 / 100, (a * b) / 1000 * 100]),
        e: `On calcule sans virgule : ${a} × ${b} = ${a * b}. Il y a deux chiffres après la virgule en tout (un dans chaque facteur), donc ${fmt(r)}.` }
    }
    const x = A.ent(12, 480)
    if (type === 'moitie') {
      return { q: `${x} × 0,5 = ?`, r: nombres(x / 2, [x * 5, x / 5, x * 2]),
        e: `× 0,5, c’est prendre la moitié : ${x} ÷ 2 = ${fmt(x / 2)}. Multiplier par un nombre plus petit que 1 fait diminuer.` }
    }
    return { q: `${x} × 0,1 = ?`, r: nombres(x / 10, [x * 10, x / 100, x + 0.1]),
      e: `× 0,1, c’est diviser par 10 : ${x} devient ${fmt(x / 10)}.` }
  }

  function diviser(n, A) {
    if (n === 1) {
      const a = A.ent(2, 9)
      const b = A.ent(2, 10)
      return { q: `${a * b} ÷ ${a} = ?`, r: nombres(b, [b + 1, b - 1, a]),
        e: `Dans la table de ${a} : ${a} × ${b} = ${a * b}. Donc ${a * b} ÷ ${a} = ${b}.` }
    }
    if (n === 2) {
      const d = A.ent(3, 9)
      const q = A.ent(3, 9)
      const reste = A.ent(1, d - 1)
      const a = d * q + reste
      const f = (x, y) => `${x} reste ${y}`
      return { q: `${a} ÷ ${d} : quotient et reste ?`, r: propositions(f(q, reste), [f(q - 1, reste + d), f(q + 1, reste), f(q, reste + 1), f(q, reste - 1)]),
        e: `Dans la table de ${d}, le plus grand résultat qui ne dépasse pas ${a} est ${d} × ${q} = ${d * q}. Il reste ${a} − ${d * q} = ${reste}, plus petit que ${d} : c’est fini. (${f(q - 1, reste + d)} ne va pas : le reste doit être plus petit que ${d}.)` }
    }
    if (n === 3) {
      const d = A.ent(2, 9)
      const q = A.ent(11, 39)
      const a = d * q
      // Découpage en un multiple de 10×d et le reste.
      const gros = d * 10 * Math.floor(q / 10)
      return { q: `${a} ÷ ${d} = ?`, r: nombres(q, [q + 1, q - 1, q + 10]),
        e: `On découpe ${a} en morceaux faciles : ${gros} + ${a - gros}. ${gros} ÷ ${d} = ${gros / d} et ${a - gros} ÷ ${d} = ${(a - gros) / d}. Total : ${q}.` }
    }
    if (n === 4) {
      const x = A.ent(3, 90)
      const k = A.choisir([0.5, 0.1, 0.25])
      const r = x / k
      const e = {
        0.5: `÷ 0,5, c’est se demander combien de moitiés il y a : deux fois plus. ${x} × 2 = ${r}.`,
        0.1: `÷ 0,1, c’est combien de dixièmes : dix fois plus. ${x} × 10 = ${r}.`,
        0.25: `÷ 0,25, c’est combien de quarts : quatre fois plus. ${x} × 4 = ${r}.`,
      }[k]
      return { q: `${x} ÷ ${fmt(k)} = ?`, r: nombres(r, [x * k, x / 2, r / 10 === x ? x / 10 : r * 10]), e: e + ' Diviser par un nombre plus petit que 1 fait augmenter.' }
    }
    const d = A.choisir([12, 15, 16, 24, 25])
    const q = A.ent(12, 36)
    if (q % 10 === 0) return diviser(n, A)
    const a = d * q
    const vingt = d * 10 * Math.floor(q / 10)
    return { q: `${a} ÷ ${d} = ?`, r: nombres(q, [q + 1, q - 1, q + 10, Math.round(a / (d - 1))]),
      e: `On cherche par paquets : ${d} × ${Math.floor(q / 10) * 10} = ${vingt}. Il reste ${a - vingt}, et ${d} × ${q % 10} = ${a - vingt}. Donc ${Math.floor(q / 10) * 10} + ${q % 10} = ${q}.` }
  }

  // ---- Maths du collège -------------------------------------------------------

  function priorites(n, A) {
    if (n === 1) {
      const a = A.ent(2, 12); const b = A.ent(2, 9); const c = A.ent(2, 9)
      const r = a + b * c
      return { q: `${a} + ${b} × ${c} = ?`, r: nombres(r, [(a + b) * c, a + b + c, r + 1]),
        e: `La multiplication passe avant l’addition : ${b} × ${c} = ${b * c}, puis ${a} + ${b * c} = ${r}. Calculer de gauche à droite donnerait ${(a + b) * c}.` }
    }
    if (n === 2) {
      const a = A.ent(4, 9); const b = A.ent(4, 9); const c = A.ent(2, 5); const d = A.ent(2, a * b / c - 1 > 2 ? Math.min(9, Math.floor(a * b / c) - 1) : 2)
      const r = a * b - c * d
      return { q: `${a} × ${b} − ${c} × ${d} = ?`, r: nombres(r, [(a * b - c) * d, a * (b - c) * d, r + c]),
        e: `D’abord les deux multiplications : ${a} × ${b} = ${a * b} et ${c} × ${d} = ${c * d}. Ensuite ${a * b} − ${c * d} = ${r}.` }
    }
    if (n === 3) {
      const a = A.ent(2, 9); const b = A.ent(2, 9); const c = A.ent(2, 7); const d = A.ent(1, 9)
      const r = (a + b) * c - d
      return { q: `(${a} + ${b}) × ${c} − ${d} = ?`, r: nombres(r, [a + b * c - d, (a + b) * (c - d), r + d]),
        e: `Les parenthèses d’abord : ${a} + ${b} = ${a + b}. Puis la multiplication : ${a + b} × ${c} = ${(a + b) * c}. Enfin ${(a + b) * c} − ${d} = ${r}.` }
    }
    if (n === 4) {
      const a = A.ent(2, 6); const b = A.ent(2, 8); const c = A.ent(2, 8); const e = A.ent(2, 6); const d = e * A.ent(2, 9)
      const r = a * (b + c) - d / e
      return { q: `${a} × (${b} + ${c}) − ${d} ÷ ${e} = ?`, r: nombres(r, [(a * (b + c) - d) / e, a * b + c - d / e, r + e]),
        e: `Parenthèses : ${b} + ${c} = ${b + c}. Puis × et ÷ : ${a} × ${b + c} = ${a * (b + c)} et ${d} ÷ ${e} = ${d / e}. Enfin ${a * (b + c)} − ${d / e} = ${fmt(r)}.` }
    }
    const a = A.ent(1, 20); const b = A.ent(2, 4); const c = A.ent(2, 5)
    const r = a + b * c * c
    return { q: `${a} + ${b} × ${c}² = ?`, r: nombres(r, [a + (b * c) ** 2, (a + b) * c * c, a + b * c * 2]),
      e: `Les puissances passent avant tout le reste (après les parenthèses) : ${c}² = ${c * c}. Puis ${b} × ${c * c} = ${b * c * c}, puis ${a} + ${b * c * c} = ${r}.` }
  }

  function relatifs(n, A) {
    const nz = (a, b) => { let x = 0; while (x === 0) x = A.ent(a, b); return x }
    if (n === 1) {
      const a = -A.ent(2, 15); const b = A.ent(2, 15)
      const [x, y] = A.pile() ? [a, b] : [b, a]
      const r = x + y
      return { q: `${rel(x)} + ${rel(y)} = ?`, r: nombres(r, [-r, Math.abs(a) + b, -(Math.abs(a) + b)]),
        e: `Des signes différents : on fait la différence des distances à zéro, ${Math.max(-a, b)} − ${Math.min(-a, b)} = ${Math.abs(r)}, et on garde le signe du plus éloigné de zéro. Résultat : ${fmt(r)}. (Comme une dette de ${-a} et un gain de ${b}.)` }
    }
    if (n === 2) {
      const a = nz(-15, 15); const b = A.ent(2, 15)
      const r = a - -b
      return { q: `${rel(a)} − ${rel(-b)} = ?`, r: nombres(r, [a - b, -r, -a - b]),
        e: `Soustraire un nombre, c’est ajouter son opposé : − (−${b}) devient + ${b}. Donc ${rel(a)} + ${b} = ${fmt(r)}.` }
    }
    if (n === 3) {
      const a = -A.ent(2, 12); const b = nz(-12, 12)
      const r = a * b
      return { q: `${rel(a)} × ${rel(b)} = ?`, r: nombres(r, [-r, a + b, -(a + b)]),
        e: `On multiplie les distances à zéro : ${-a} × ${Math.abs(b)} = ${Math.abs(r)}. Signes ${b < 0 ? 'identiques : le produit est positif' : 'différents : le produit est négatif'}. Résultat : ${fmt(r)}.` }
    }
    if (n === 4) {
      const a = nz(-6, 6); const b = nz(-6, 6); const c = nz(-5, 5)
      const r = a * b * c
      const negs = [a, b, c].filter((x) => x < 0).length
      return { q: `${rel(a)} × ${rel(b)} × ${rel(c)} = ?`, r: nombres(r, [-r, a + b + c, Math.abs(a * b) * -Math.sign(r) * Math.abs(c) === r ? -r - 1 : Math.abs(r) + 1]),
        e: `Distances à zéro : ${Math.abs(a)} × ${Math.abs(b)} × ${Math.abs(c)} = ${Math.abs(r)}. ${negs} facteur${negs > 1 ? 's' : ''} négatif${negs > 1 ? 's' : ''} : un nombre ${negs % 2 ? 'impair' : 'pair'} de signes moins donne un résultat ${negs % 2 ? 'négatif' : 'positif'}. Résultat : ${fmt(r)}.` }
    }
    const a = nz(-10, 10); const b = -A.ent(2, 9); const c = A.ent(2, 6)
    const r = a - b * c
    return { q: `${rel(a)} − ${rel(b)} × ${c} = ?`, r: nombres(r, [(a - b) * c, a + b * c, -r]),
      e: `La multiplication d’abord : ${rel(b)} × ${c} = ${fmt(b * c)}. Puis ${rel(a)} − ${rel(b * c)}, c’est ${rel(a)} + ${fmt(-b * c)} = ${fmt(r)}.` }
  }

  function fractions(n, A) {
    if (n === 1) {
      const d = A.choisir([2, 3, 4, 5, 10])
      const num = A.ent(1, d - 1)
      const q = d * A.ent(2, 12)
      const r = (q / d) * num
      return { q: `Combien font ${num}/${d} de ${q} ?`, r: nombres(r, [q / d, q * num / (d + 1) === r ? r + 1 : Math.round(q * num / (d + 1)), q - num]),
        e: `On partage ${q} en ${d} parts égales : ${q} ÷ ${d} = ${q / d}. On en prend ${num} : ${q / d} × ${num} = ${r}.` }
    }
    if (n === 2) {
      const paires = [[1, 2], [1, 3], [2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 6], [3, 7], [5, 8], [7, 9]]
      const [p, q] = A.choisir(paires)
      const k = A.ent(2, 8)
      const a = p * k; const b = q * k
      const demi = k % 2 === 0 && k > 2 ? `${a / 2}/${b / 2}` : `${p + 1}/${q + 1}`
      return { q: `Simplifier au maximum ${a}/${b}`, r: propositions(`${p}/${q}`, [demi, `${q}/${p}`, `${a - k}/${b - k}`], [`${p}/${q + 1}`, `${p + 1}/${q}`]),
        e: `${a} et ${b} sont tous les deux dans la table de ${k} : ${a} = ${k} × ${p} et ${b} = ${k} × ${q}. On divise le haut et le bas par ${k} : ${p}/${q}. Plus rien ne divise ${p} et ${q} à la fois : c’est fini.` }
    }
    if (n === 3) {
      const d = A.choisir([5, 7, 8, 9, 11])
      const a = A.ent(1, d - 2); const b = A.ent(1, d - a - 1)
      return { q: `${a}/${d} + ${b}/${d} = ?`, r: propositions(frac(a + b, d), [`${a + b}/${2 * d}`, `${a * b}/${d}`, frac(a + b + 1, d)], [frac(a + b - 1, d)]),
        e: `Même dénominateur : on additionne les numérateurs et on garde les ${d}e : ${a} + ${b} = ${a + b}, donc ${frac(a + b, d)}. On n’additionne jamais les dénominateurs (des ${d}e plus des ${d}e restent des ${d}e).` }
    }
    if (n === 4) {
      const paires = [[2, 3], [3, 4], [2, 5], [4, 6], [3, 5], [2, 7], [4, 5], [6, 8]]
      const [b, d] = A.choisir(paires)
      const a = A.ent(1, b - 1); const c = A.ent(1, d - 1)
      const m = (b * d) / pgcd(b, d)
      const num = a * (m / b) + c * (m / d)
      return { q: `${a}/${b} + ${c}/${d} = ?`, r: propositions(frac(num, m), [`${a + c}/${b + d}`, frac(a * d + c * b, b + d), frac(a + c, m)], [frac(num + 1, m)]),
        e: `On met au même dénominateur, ${m} : ${a}/${b} = ${a * (m / b)}/${m} et ${c}/${d} = ${c * (m / d)}/${m}. Puis ${a * (m / b)} + ${c * (m / d)} = ${num}, donc ${num}/${m}${frac(num, m) !== `${num}/${m}` ? ` = ${frac(num, m)}` : ''}.` }
    }
    const a = A.ent(1, 7); const b = A.ent(2, 9); const c = A.ent(1, 7); const d = A.ent(2, 9)
    if (A.pile()) {
      return { q: `${a}/${b} × ${c}/${d} = ?`, r: propositions(frac(a * c, b * d), [frac(a * d, b * c), `${a + c}/${b + d}`, frac(a * c, b + d)], [frac(a * c + 1, b * d)]),
        e: `On multiplie les numérateurs entre eux et les dénominateurs entre eux : ${a} × ${c} = ${a * c}, ${b} × ${d} = ${b * d}. ${a * c}/${b * d}${frac(a * c, b * d) !== `${a * c}/${b * d}` ? `, soit ${frac(a * c, b * d)} une fois simplifié` : ''}.` }
    }
    return { q: `${a}/${b} ÷ ${c}/${d} = ?`, r: propositions(frac(a * d, b * c), [frac(a * c, b * d), frac(b * c, a * d), frac(a * d + 1, b * c)], [frac(a * d, b * c + 1)]),
      e: `Diviser par une fraction, c’est multiplier par son inverse : ${a}/${b} × ${d}/${c} = ${a * d}/${b * c}${frac(a * d, b * c) !== `${a * d}/${b * c}` ? ` = ${frac(a * d, b * c)}` : ''}.` }
  }

  function pourcentages(n, A) {
    if (n === 1 || n === 2) {
      const p = n === 1 ? A.choisir([10, 50, 25]) : A.choisir([20, 5, 75, 30, 15])
      const x = A.ent(2, 24) * 20
      const r = (x * p) / 100
      const chemin = {
        10: `10 %, c’est diviser par 10 : ${x} ÷ 10 = ${fmt(r)}.`,
        50: `50 %, c’est la moitié : ${x} ÷ 2 = ${fmt(r)}.`,
        25: `25 %, c’est le quart : la moitié de la moitié, ${x} → ${x / 2} → ${fmt(r)}.`,
        20: `20 %, c’est deux fois 10 % : ${x / 10} × 2 = ${fmt(r)}.`,
        5: `5 %, c’est la moitié de 10 % : ${x / 10} ÷ 2 = ${fmt(r)}.`,
        75: `75 %, c’est trois quarts : ${x} ÷ 4 = ${x / 4}, × 3 = ${fmt(r)}.`,
        30: `30 %, c’est trois fois 10 % : ${x / 10} × 3 = ${fmt(r)}.`,
        15: `15 % = 10 % + 5 % : ${x / 10} + ${x / 20} = ${fmt(r)}.`,
      }[p]
      return { q: `Combien font ${p} % de ${x} € ?`, r: nombres(r, [x / p, r * 10, x - r], '€'), e: chemin }
    }
    if (n === 3 || n === 4) {
      const hausse = n === 3
      const p = A.choisir([10, 20, 25, 15, 30, 40])
      const x = A.ent(2, 20) * 20
      const delta = (x * p) / 100
      const r = hausse ? x + delta : x - delta
      const coef = hausse ? 1 + p / 100 : 1 - p / 100
      return {
        q: hausse ? `Un prix de ${x} € augmente de ${p} %. Nouveau prix ?` : `Un article à ${x} € est soldé à −${p} %. Prix soldé ?`,
        r: nombres(r, [hausse ? x + p : x - p, delta, hausse ? x - delta : x + delta], '€'),
        e: `${p} % de ${x}, c’est ${fmt(delta)} €. ${hausse ? `${x} + ${fmt(delta)}` : `${x} − ${fmt(delta)}`} = ${fmt(r)} €. En un seul calcul : ${x} × ${fmt(coef)} = ${fmt(r)}.`,
      }
    }
    if (A.pile()) {
      const p = A.choisir([10, 20, 30, 50])
      const effet = -(p * p) / 100
      const f = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + fmt(Math.abs(x)) + ' %'
      return { q: `Un prix augmente de ${p} %, puis baisse de ${p} %. Au total ?`, r: propositions(f(effet), ['0 %', f(-effet), f(effet / 2)]),
        e: `Les pourcentages se multiplient, ils ne s’ajoutent pas : × ${fmt(1 + p / 100)} puis × ${fmt(1 - p / 100)} = × ${fmt((1 + p / 100) * (1 - p / 100))}. La baisse porte sur un prix déjà augmenté : au total ${f(effet)}.` }
    }
    const b = A.choisir([20, 25, 40, 50, 80, 200])
    const p = A.choisir([5, 10, 15, 20, 25, 30, 40, 60, 75])
    const a = (b * p) / 100
    if (!Number.isInteger(a)) return pourcentages(5, A)
    return { q: `${a} sur ${b}, cela fait quel pourcentage ?`, r: nombres(p, [a, Math.round((b / a) * 10) / 10, 100 - p], '%'),
      e: `On divise la partie par le tout : ${a} ÷ ${b} = ${fmt(a / b)}, soit ${p} %. Autre chemin : ${a}/${b} = ${p}/100.` }
  }

  function proportionnalite(n, A) {
    const objets = ['cahiers', 'baguettes', 'kilos de pommes', 'litres de lait', 'places de cinéma', 'stylos']
    if (n === 1) {
      const o = A.choisir(objets); const u = A.ent(2, 9); const a = A.ent(2, 5); const b = A.ent(6, 12)
      return { q: `${a} ${o} coûtent ${a * u} €. Combien coûtent ${b} ${o} ?`, r: nombres(b * u, [a * u + (b - a), b * u + u, a * u * b], '€'),
        e: `On passe par l’unité : 1 coûte ${a * u} ÷ ${a} = ${u} €. Donc ${b} coûtent ${b} × ${u} = ${b * u} €.` }
    }
    if (n === 2) {
      const o = A.choisir(objets); const u = A.ent(3, 9) / 2; const a = A.choisir([2, 4, 6]); const b = A.choisir([3, 5, 7, 9, 10])
      const r = b * u
      return { q: `${a} ${o} coûtent ${eur(a * u)} €. Combien coûtent ${b} ${o} ?`, r: nombres(r, [a * u + (b - a), Math.round(r), r + u], '€'),
        e: `1 coûte ${eur(a * u)} ÷ ${a} = ${eur(u)} €. Donc ${b} coûtent ${b} × ${eur(u)} = ${eur(r)} €. On peut aussi passer par un nombre commode (2, 10…).` }
    }
    if (n === 3) {
      const v = A.choisir([40, 60, 80, 90, 120])
      if (A.pile()) {
        const t = A.choisir([15, 20, 30, 45, 90])
        const d = (v * t) / 60
        return { q: `À ${v} km/h, quelle distance parcourt-on en ${t} min ?`, r: nombres(d, [v * t / 100, v - t, d * 2], 'km'),
          e: `${t} min, c’est ${fmt(t / 60)} heure (${t}/60). ${v} × ${fmt(t / 60)} = ${fmt(d)} km. Distance = vitesse × durée.` }
      }
      const tmin = A.choisir([30, 45, 90, 120, 150])
      const d = (v * tmin) / 60
      const f = (m) => (m < 60 ? `${m} min` : m % 60 ? heures(m) : `${m / 60} h`)
      return { q: `${fmt(d)} km à ${v} km/h : combien de temps ?`, r: propositions(f(tmin), [`${Math.floor(d / v)} h ${Math.round(((d / v) % 1) * 100)}`, f(tmin + 15), f(tmin - 15)], [f(tmin + 30)]),
        e: `Durée = distance ÷ vitesse : ${fmt(d)} ÷ ${v} = ${fmt(tmin / 60)} h. Et ${fmt((tmin % 60) / 60)} h, c’est ${tmin % 60} minutes (on multiplie par 60), donc ${f(tmin)}. Piège : ${fmt(tmin / 60)} h n’est pas « ${Math.floor(tmin / 60)} h ${Math.round((tmin / 60 % 1) * 100)} ».` }
    }
    if (n === 4) {
      const ech = A.choisir([10000, 25000, 50000, 100000])
      const cm = A.ent(2, 12)
      const km = (cm * ech) / 100000
      return { q: `Sur une carte au 1/${fmt(ech)}, ${cm} cm représentent combien dans la réalité ?`, r: nombres(km, [km * 10, km / 10, cm * ech / 1000], 'km'),
        e: `1 cm sur la carte = ${fmt(ech)} cm en vrai. ${cm} × ${fmt(ech)} = ${fmt(cm * ech)} cm. Pour passer en km, on divise par 100 000 (100 cm dans 1 m, 1 000 m dans 1 km) : ${fmt(km)} km.` }
    }
    if (A.pile()) {
      const ms = A.choisir([5, 10, 15, 20, 25, 30])
      const kmh = ms * 3.6
      return { q: `${ms} m/s, cela fait combien en km/h ?`, r: nombres(kmh, [ms * 60, ms / 3.6, ms * 36], 'km/h'),
        e: `En 1 heure il y a 3 600 s : ${ms} m/s × 3 600 = ${fmt(ms * 3600)} m par heure, soit ${fmt(kmh)} km/h. Raccourci : × 3,6.` }
    }
    const pers = A.choisir([4, 6, 8]); const voulu = A.choisir([3, 5, 10, 12]); const g = A.choisir([200, 240, 300, 360, 480])
    const r = (g / pers) * voulu
    if (!Number.isInteger(r * 10)) return proportionnalite(4, A)
    return { q: `Une recette pour ${pers} personnes demande ${g} g de farine. Pour ${voulu} personnes ?`, r: nombres(r, [g + (voulu - pers) * 10, g * voulu / 10, r + g / pers], 'g'),
      e: `Pour 1 personne : ${g} ÷ ${pers} = ${fmt(g / pers)} g. Pour ${voulu} : ${fmt(g / pers)} × ${voulu} = ${fmt(r)} g.` }
  }

  function equations(n, A) {
    const x = n >= 4 ? A.choisir([-6, -5, -4, -3, -2, 2, 3, 4, 5, 6, 7, 8]) : A.ent(2, 12)
    if (n === 1) {
      const a = A.ent(3, 25); const b = x + a
      return { q: `Trouver x : x + ${a} = ${b}`, r: nombres(x, [b + a, a - b, x + 1]),
        e: `On enlève ${a} des deux côtés : x = ${b} − ${a} = ${x}. Vérification : ${x} + ${a} = ${b}.` }
    }
    if (n === 2) {
      const a = A.ent(2, 9); const b = a * x
      return { q: `Trouver x : ${a}x = ${b}`, r: nombres(x, [b - a, b * a, x + 1]),
        e: `${a}x veut dire ${a} × x. On divise les deux côtés par ${a} : x = ${b} ÷ ${a} = ${x}.` }
    }
    if (n === 3) {
      const a = A.ent(2, 9); const b = A.ent(1, 20); const c = a * x + b
      return { q: `Trouver x : ${a}x + ${b} = ${c}`, r: nombres(x, [(c + b) / a, c / a - b, c - b, x + 1].filter(Number.isInteger)),
        e: `D’abord on enlève ${b} des deux côtés : ${a}x = ${c - b}. Puis on divise par ${a} : x = ${x}. Vérification : ${a} × ${x} + ${b} = ${c}.` }
    }
    if (n === 4) {
      const c = A.ent(1, 5); const a = c + A.ent(1, 5); const b = A.ent(-10, 10); const d = (a - c) * x + b
      const g = (k, m) => `${k}x ${m < 0 ? '−' : '+'} ${Math.abs(m)}`
      return { q: `Trouver x : ${g(a, b)} = ${g(c, d)}`, r: nombres(x, [(d + b) / (a - c), (d - b) / (a + c), -x, d - b].filter(Number.isInteger)),
        e: `On regroupe les x d’un côté : ${a}x − ${c}x = ${a - c}x. Les nombres de l’autre : ${fmt(d)} − ${rel(b)} = ${fmt(d - b)}. Donc ${a - c}x = ${fmt(d - b)}, et x = ${fmt(x)}.` }
    }
    const a = A.ent(2, 6); const b = A.ent(-5, 7) || 3; const c = a * (x + b)
    return { q: `Trouver x : ${a}(x ${b < 0 ? '−' : '+'} ${Math.abs(b)}) = ${fmt(c)}`, r: nombres(x, [c / a + b, (c - b) / a, c - a - b, -x].filter((v) => Number.isInteger(v) && v !== x)),
      e: `On divise d’abord par ${a} : x ${b < 0 ? '−' : '+'} ${Math.abs(b)} = ${fmt(c / a)}. Puis on ${b < 0 ? 'ajoute' : 'enlève'} ${Math.abs(b)} : x = ${fmt(x)}. (On peut aussi développer : ${a}x ${b < 0 ? '−' : '+'} ${Math.abs(a * b)} = ${fmt(c)}.)` }
  }

  function puissances(n, A) {
    if (n === 1) {
      const a = A.ent(2, 15); const r = a * a
      const e = a % 10 === 5 && a > 5
        ? `${a}² = ${a} × ${a}. Astuce pour ceux qui finissent par 5 : ${Math.floor(a / 10)} × ${Math.floor(a / 10) + 1} = ${Math.floor(a / 10) * (Math.floor(a / 10) + 1)}, puis on écrit 25 derrière : ${r}.`
        : `${a}² se lit « ${a} au carré » : ${a} × ${a} = ${r}. Ce n’est pas ${a} × 2 = ${2 * a}.`
      return { q: `${a}² = ?`, r: nombres(r, [2 * a, r + a, r - a]), e }
    }
    if (n === 2) {
      if (A.pile()) {
        const a = A.ent(2, 6); const r = a ** 3
        return { q: `${a}³ = ?`, r: nombres(r, [3 * a, a * a, r + a * a]), e: `${a}³ = ${a} × ${a} × ${a} = ${a * a} × ${a} = ${r}.` }
      }
      const k = A.ent(3, 10); const r = 2 ** k
      return { q: `2${exposant(k)} = ?`, r: nombres(r, [2 * k, r / 2, r * 2]), e: `On double ${k} fois en partant de 1 : ${Array.from({ length: k }, (_, i) => 2 ** (i + 1)).join(' → ')}.` }
    }
    if (n === 3) {
      if (A.pile()) {
        const k = A.choisir([-3, -2, -1, 2, 3, 4, 6])
        const r = 10 ** k
        const ecrit = k < 0 ? '0,' + '0'.repeat(-k - 1) + '1' : fmt(r)
        const faux = [k < 0 ? '0,' + '0'.repeat(-k) + '1' : fmt(r * 10), k < 0 ? '−' + fmt(10 ** -k) : fmt(10 * k), k < 0 ? fmt(-10 * k) : fmt(r / 10)]
        return { q: `10${exposant(k)} = ?`, r: propositions(ecrit, faux),
          e: k < 0 ? `Un exposant négatif donne une fraction : 10${exposant(k)} = 1/${fmt(10 ** -k)} = ${ecrit}. Le 1 est au ${-k}e rang après la virgule.` : `10${exposant(k)} : un 1 suivi de ${k} zéros, ${ecrit}.` }
      }
      const m = A.ent(11, 99) / 10; const k = A.ent(2, 6); const x = Math.round(m * 10 ** k)
      return { q: `${fmt(x)} = ${fmt(m)} × 10ⁿ. Combien vaut n ?`, r: nombres(k, [k + 1, k - 1, String(x).length]),
        e: `De ${fmt(m)} à ${fmt(x)}, la virgule avance de ${k} rang${k > 1 ? 's' : ''} : ${fmt(x)} = ${fmt(m)} × 10${exposant(k)}. C’est l’écriture scientifique : un seul chiffre avant la virgule.` }
    }
    if (n === 4) {
      if (A.pile()) {
        const a = A.ent(4, 20); const r = a * a
        return { q: `√${r} = ?`, r: nombres(a, [r / 2, a + 1, a - 1]), e: `La racine carrée de ${r}, c’est le nombre qui, multiplié par lui-même, donne ${r} : ${a} × ${a} = ${r}.` }
      }
      const a = A.ent(3, 12); const x = a * a + A.ent(1, 2 * a)
      return { q: `√${x} est entre…`, r: propositions(`${a} et ${a + 1}`, [`${a - 1} et ${a}`, `${a + 1} et ${a + 2}`, `${Math.floor(x / 2) - 1} et ${Math.floor(x / 2)}`]),
        e: `${a}² = ${a * a} et ${a + 1}² = ${(a + 1) ** 2}. ${x} est entre les deux, donc √${x} est entre ${a} et ${a + 1}.` }
    }
    const b = A.ent(2, 7); const m = A.ent(2, 6); const k = A.ent(2, 5)
    const t = A.choisir(['produit', 'puissance', 'quotient'])
    const P = (e) => `${b}${exposant(e)}`
    if (t === 'produit') return { q: `${P(m)} × ${P(k)} = ?`, r: propositions(P(m + k), [P(m * k), `${b * b}${exposant(m + k)}`, `${b * b}${exposant(m * k)}`]),
      e: `${P(m)} × ${P(k)} : on met bout à bout ${m} facteurs ${b} puis ${k} facteurs ${b}, soit ${m + k} facteurs. On ajoute les exposants : ${P(m + k)}.` }
    if (t === 'puissance') return { q: `(${P(m)})${exposant(k)} = ?`, r: propositions(P(m * k), [P(m + k), `${b * k}${exposant(m)}`, P(m ** k)]),
      e: `(${P(m)})${exposant(k)}, c’est ${P(m)} écrit ${k} fois et multiplié : ${k} paquets de ${m} facteurs. On multiplie les exposants : ${P(m * k)}.` }
    const g = m + k
    return { q: `${P(g)} ÷ ${P(k)} = ?`, r: propositions(P(m), [P(g / k === Math.floor(g / k) ? g / k : g + k), `1${exposant(m)}`, P(g + k)]),
      e: `On simplifie ${k} facteurs ${b} en haut et en bas : il en reste ${g} − ${k} = ${m}. On soustrait les exposants : ${P(m)}.` }
  }

  // ---- Géométrie --------------------------------------------------------------

  function pythagore(n, A) {
    const triplets = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41]]
    if (n <= 3) {
      const [p, q, h] = n === 1 ? A.choisir([[3, 4, 5], [6, 8, 10], [5, 12, 13]]) : A.choisir(triplets)
      const k = n === 1 ? A.ent(1, 3) : p < 9 ? A.ent(1, 3) : 1
      // Les deux côtés de l'angle droit, dans un ordre ou dans l'autre.
      const [a, b, c] = A.pile() ? [p * k, q * k, h * k] : [q * k, p * k, h * k]
      if (n <= 2) {
        return { q: `Triangle rectangle : les côtés de l’angle droit mesurent ${a} cm et ${b} cm. Longueur de l’hypoténuse ?`,
          fig: { t: 'triangleRect', a: `${a}`, b: `${b}`, c: '?' },
          r: nombres(c, [a + b, a * a + b * b, Math.round(Math.sqrt(a + b) * 10) / 10], 'cm'),
          e: `Pythagore : hypoténuse² = ${a}² + ${b}² = ${a * a} + ${b * b} = ${c * c}. Donc hypoténuse = √${c * c} = ${c} cm.` }
      }
      return { q: `Triangle rectangle : hypoténuse ${c} cm, un côté de l’angle droit ${a} cm. L’autre côté ?`,
        fig: { t: 'triangleRect', a: `${a}`, b: '?', c: `${c}` },
        r: nombres(b, [c - a, Math.round(Math.sqrt(c * c + a * a) * 10) / 10, c * c - a * a], 'cm'),
        e: `${c}² = ${a}² + ?², donc ?² = ${c * c} − ${a * a} = ${b * b}, et ? = √${b * b} = ${b} cm. On soustrait, car l’hypoténuse est le plus grand côté.` }
    }
    if (n === 4) {
      const [p, q, h] = A.choisir(triplets.slice(0, 4)); const k = A.ent(1, 3)
      const droit = A.pile()
      const [a, b, c] = [p * k, q * k, h * k + (droit ? 0 : A.choisir([-1, 1]))]
      return { q: `Un triangle a des côtés de ${a}, ${b} et ${c} cm. Est-il rectangle ?`, fig: { t: 'triangleRect', a: `${a}`, b: `${b}`, c: `${c}`, douteux: true },
        r: propositions(droit ? 'Oui' : 'Non', [droit ? 'Non' : 'Oui', 'On ne peut pas savoir sans mesurer', 'Seulement s’il est isocèle']),
        e: `On compare le carré du plus grand côté à la somme des deux autres : ${c}² = ${c * c} et ${a}² + ${b}² = ${a * a + b * b}. ${droit ? 'Égalité : il est rectangle (réciproque de Pythagore).' : 'Pas d’égalité : il n’est pas rectangle.'}` }
    }
    const a = A.ent(2, 9); const b = A.ent(2, 9)
    const c = Math.round(Math.sqrt(a * a + b * b) * 10) / 10
    if (Number.isInteger(Math.sqrt(a * a + b * b))) return pythagore(2, A)
    return { q: `Triangle rectangle de côtés ${a} cm et ${b} cm autour de l’angle droit. Hypoténuse, au dixième ?`,
      fig: { t: 'triangleRect', a: `${a}`, b: `${b}`, c: '?' },
      r: nombres(c, [a + b, Math.round((c + 0.5) * 10) / 10, Math.round(Math.sqrt(Math.abs(a * a - b * b)) * 10) / 10 || c - 1], 'cm'),
      e: `${a}² + ${b}² = ${a * a} + ${b * b} = ${a * a + b * b}. √${a * a + b * b} ≈ ${fmt(c)} (car ${Math.floor(c)}² = ${Math.floor(c) ** 2} et ${Math.floor(c) + 1}² = ${(Math.floor(c) + 1) ** 2}). L’hypoténuse est toujours plus courte que la somme des deux autres côtés.` }
  }

  function thales(n, A) {
    const rapports = n === 1 ? [[1, 2]] : [[1, 3], [2, 3], [3, 4], [2, 5], [3, 5], [1, 4]]
    const [p, q] = A.choisir(rapports)
    const s1 = A.ent(1, 4); const s2 = A.ent(1, 4); const s3 = A.ent(n === 1 ? 2 : 1, n === 1 ? 9 : 5)
    const AM = p * s1; const AB = q * s1; const AN = p * s2; const AC = q * s2; const MN = p * s3; const BC = q * s3
    const fig = { t: 'thales' }
    const base = 'M est sur [AB], N sur [AC], et (MN) est parallèle à (BC).'
    if (n === 1) {
      return { q: `${base} M et N sont les milieux. BC = ${BC} cm. MN ?`, fig, r: nombres(MN, [BC * 2, BC - 1, BC], 'cm'),
        e: `La droite des milieux : MN est la moitié de BC. ${BC} ÷ 2 = ${fmt(MN)} cm. C’est Thalès avec un rapport 1/2.` }
    }
    if (n === 2) {
      return { q: `${base} AM = ${AM}, AB = ${AB}, AC = ${AC}. AN ?`, fig, r: nombres(AN, [AC - (AB - AM), AC * AB / AM, AN + 1].map((v) => Math.round(v * 100) / 100)),
        e: `Thalès : AM/AB = AN/AC. Ici ${AM}/${AB} = AN/${AC}, donc AN = ${AC} × ${AM} ÷ ${AB} = ${fmt(AN)}. Le petit triangle est une réduction du grand, de rapport ${frac(p, q)}.` }
    }
    if (n === 3) {
      return { q: `${base} AM = ${AM}, AB = ${AB}, BC = ${BC}. MN ?`, fig, r: nombres(MN, [BC - (AB - AM), BC * AB / AM, MN + 1].map((v) => Math.round(v * 100) / 100)),
        e: `Thalès : AM/AB = MN/BC. Donc MN = ${BC} × ${AM} ÷ ${AB} = ${fmt(MN)}. Attention : on compare toujours une longueur du petit triangle à celle qui lui correspond dans le grand.` }
    }
    if (n === 4) {
      return { q: `${base} AM = ${AM}, AN = ${AN}, AC = ${AC}. AB ?`, fig, r: nombres(AB, [AC * AM / AN === AB ? AB + 1 : AC * AM / AN, AM * AN / AC, AB - 1].map((v) => Math.round(v * 100) / 100)),
        e: `AM/AB = AN/AC, donc ${AM}/AB = ${AN}/${AC}. Produit en croix : AB = ${AM} × ${AC} ÷ ${AN} = ${fmt(AB)}.` }
    }
    const para = A.pile()
    const AN2 = para ? AN : AN + 1
    return { q: `M sur [AB], N sur [AC]. AM = ${AM}, AB = ${AB}, AN = ${AN2}, AC = ${AC}. (MN) et (BC) sont-elles parallèles ?`, fig: { t: 'thales', douteux: true },
      r: propositions(para ? 'Oui' : 'Non', [para ? 'Non' : 'Oui', 'On ne peut pas savoir', 'Seulement si AB = AC']),
      e: `On compare les rapports : AM/AB = ${AM}/${AB} = ${fmt(AM / AB)} et AN/AC = ${AN2}/${AC} = ${fmt(AN2 / AC)}. ${para ? 'Égaux : les droites sont parallèles (réciproque de Thalès).' : 'Différents : elles ne sont pas parallèles.'}` }
  }

  function aires(n, A) {
    if (n === 1) {
      const L = A.ent(4, 15); const l = A.ent(2, L - 1)
      if (A.pile()) return { q: `Rectangle de ${L} cm sur ${l} cm. Son aire ?`, fig: { t: 'rectangle', L: `${L} cm`, l: `${l} cm` },
        r: nombres(L * l, [2 * (L + l), L + l, L * l * 2], 'cm²'), e: `Aire du rectangle = longueur × largeur = ${L} × ${l} = ${L * l} cm² : le nombre de carrés de 1 cm qu’on peut y poser.` }
      return { q: `Rectangle de ${L} cm sur ${l} cm. Son périmètre ?`, fig: { t: 'rectangle', L: `${L} cm`, l: `${l} cm` },
        r: nombres(2 * (L + l), [L * l, L + l, 2 * L + l], 'cm'), e: `Le périmètre, c’est le tour : ${L} + ${l} + ${L} + ${l} = 2 × (${L} + ${l}) = ${2 * (L + l)} cm.` }
    }
    if (n === 2) {
      const b = A.ent(3, 14); const h = A.ent(2, 10) * (b % 2 ? 2 : 1)
      const r = (b * h) / 2
      return { q: `Triangle de base ${b} cm et de hauteur ${h} cm. Son aire ?`, fig: { t: 'triangle', base: `${b} cm`, h: `${h} cm` },
        r: nombres(r, [b * h, b + h, (b + h) / 2], 'cm²'), e: `Un triangle, c’est la moitié du rectangle qui l’entoure : ${b} × ${h} ÷ 2 = ${fmt(r)} cm².` }
    }
    if (n === 3) {
      const rayon = A.ent(1, 10)
      if (A.pile()) {
        const r = 3.14 * rayon * rayon
        return { q: `Disque de rayon ${rayon} cm. Son aire (π ≈ 3,14) ?`, fig: { t: 'cercle', r: `${rayon} cm` },
          r: nombres(r, [2 * 3.14 * rayon, 3.14 * rayon, 3.14 * 4 * rayon * rayon], 'cm²'), e: `Aire du disque = π × r² = 3,14 × ${rayon} × ${rayon} = ${fmt(r)} cm². Ne pas confondre avec le périmètre, 2 × π × r.` }
      }
      const r = 2 * 3.14 * rayon
      return { q: `Cercle de rayon ${rayon} cm. Sa longueur (π ≈ 3,14) ?`, fig: { t: 'cercle', r: `${rayon} cm` },
        r: nombres(r, [3.14 * rayon * rayon === r ? r + 1 : 3.14 * rayon * rayon, 3.14 * rayon, 2 * rayon], 'cm'), e: `Périmètre du cercle = 2 × π × r = π × diamètre = 3,14 × ${2 * rayon} = ${fmt(r)} cm. Un peu plus de 3 fois le diamètre.` }
    }
    if (n === 4) {
      const b = A.ent(2, 8); const B = b + A.ent(2, 8); const h = A.ent(2, 8) * 2
      const r = ((B + b) * h) / 2
      return { q: `Trapèze : grande base ${B} cm, petite base ${b} cm, hauteur ${h} cm. Son aire ?`, fig: { t: 'trapeze', B: `${B} cm`, b: `${b} cm`, h: `${h} cm` },
        r: nombres(r, [(B + b) * h, B * b * h / 2, B * h], 'cm²'), e: `Aire = (grande base + petite base) × hauteur ÷ 2 = (${B} + ${b}) × ${h} ÷ 2 = ${fmt(r)} cm². On fait la moyenne des deux bases, puis × hauteur.` }
    }
    const t = A.choisir(['m2', 'volume', 'litres'])
    if (t === 'm2') {
      const x = A.ent(2, 9)
      return { q: `${x} m² = combien de cm² ?`, r: nombres(x * 10000, [x * 100, x * 1000, x * 100000], 'cm²'),
        e: `1 m = 100 cm, donc 1 m² = 100 × 100 = 10 000 cm². ${x} m² = ${fmt(x * 10000)} cm². Pour les aires, on multiplie deux fois.` }
    }
    if (t === 'volume') {
      const a = A.ent(2, 9); const b = A.ent(2, 9); const c = A.ent(2, 6)
      return { q: `Une boîte de ${a} cm × ${b} cm × ${c} cm. Son volume ?`, r: nombres(a * b * c, [a + b + c, 2 * (a * b + b * c + a * c), a * b * c * 2], 'cm³'),
        e: `Volume d’un pavé = longueur × largeur × hauteur = ${a} × ${b} × ${c} = ${a * b * c} cm³.` }
    }
    const L = A.ent(2, 9) / 2
    return { q: `${fmt(L)} L = combien de cm³ ?`, r: nombres(L * 1000, [L * 100, L * 10, L * 10000], 'cm³'),
      e: `1 L = 1 dm³ = 1 000 cm³ (un cube de 10 cm de côté). ${fmt(L)} × 1 000 = ${fmt(L * 1000)} cm³.` }
  }

  function angles(n, A) {
    if (n === 1) {
      const a = A.ent(25, 90); const b = A.ent(20, 150 - a); const c = 180 - a - b
      return { q: `Dans un triangle, deux angles mesurent ${a}° et ${b}°. Le troisième ?`, fig: { t: 'angles', A: `${a}°`, B: `${b}°`, C: '?' },
        r: nombres(c, [360 - a - b, 90 - b, a + b], '°'), e: `La somme des angles d’un triangle fait toujours 180° : 180 − ${a} − ${b} = ${c}°.` }
    }
    if (n === 2) {
      if (A.pile()) {
        const s = A.ent(10, 70) * 2; const base = (180 - s) / 2
        return { q: `Triangle isocèle : l’angle au sommet mesure ${s}°. Chaque angle à la base ?`, fig: { t: 'angles', A: '?', B: '?', C: `${s}°`, iso: true },
          r: nombres(base, [180 - s, s / 2, (360 - s) / 2], '°'), e: `Les deux angles à la base sont égaux et se partagent 180 − ${s} = ${180 - s}°. Chacun fait ${base}°.` }
      }
      const base = A.ent(25, 80); const s = 180 - 2 * base
      return { q: `Triangle isocèle : chaque angle à la base mesure ${base}°. L’angle au sommet ?`, fig: { t: 'angles', A: `${base}°`, B: `${base}°`, C: '?', iso: true },
        r: nombres(s, [180 - base, 90 - base, base], '°'), e: `Les deux angles à la base sont égaux : 180 − ${base} − ${base} = ${s}°.` }
    }
    if (n === 3) {
      const a = A.ent(15, 75)
      const t = A.choisir(['supp', 'comp', 'oppo'])
      if (t === 'supp') return { q: `Deux angles supplémentaires : l’un mesure ${a}°. L’autre ?`, r: nombres(180 - a, [90 - a, a, 360 - a], '°'), e: `Supplémentaires : leur somme fait 180° (un angle plat). 180 − ${a} = ${180 - a}°.` }
      if (t === 'comp') return { q: `Deux angles complémentaires : l’un mesure ${a}°. L’autre ?`, r: nombres(90 - a, [180 - a, a, 360 - a], '°'), e: `Complémentaires : leur somme fait 90° (un angle droit). 90 − ${a} = ${90 - a}°.` }
      return { q: `Deux droites se coupent. Un des angles mesure ${a}°. L’angle opposé par le sommet ?`, r: nombres(a, [180 - a, 90 - a, 2 * a], '°'), e: `Deux angles opposés par le sommet sont égaux : ${a}°. Leurs voisins font ${180 - a}° chacun.` }
    }
    if (n === 4) {
      const k = A.choisir([5, 6, 8, 9, 10, 12])
      const nom = { 5: 'pentagone', 6: 'hexagone', 8: 'octogone', 9: 'ennéagone', 10: 'décagone', 12: 'dodécagone' }[k]
      const somme = (k - 2) * 180; const r = somme / k
      return { q: `Un ${nom} régulier (${k} côtés). Chacun de ses angles ?`, r: nombres(r, [360 / k, 180 - 360 / k === r ? r + 10 : 180 / k, (k * 180) / k], '°'),
        e: `On découpe le polygone en ${k - 2} triangles depuis un sommet : somme des angles = ${k - 2} × 180 = ${somme}°. Divisé en ${k} angles égaux : ${fmt(r)}°.` }
    }
    if (A.pile()) {
      const c = A.ent(20, 80) * 2
      return { q: `Un angle au centre mesure ${c}°. L’angle inscrit qui intercepte le même arc ?`, fig: { t: 'cercle', inscrit: true },
        r: nombres(c / 2, [c, c * 2, 180 - c], '°'), e: `L’angle inscrit vaut la moitié de l’angle au centre qui intercepte le même arc : ${c} ÷ 2 = ${c / 2}°.` }
    }
    const a = A.ent(30, 70); const b = A.ent(30, 70)
    return { q: `Dans un triangle, deux angles font ${a}° et ${b}°. L’angle extérieur au troisième sommet ?`, r: nombres(a + b, [180 - a - b, 360 - a - b, 180 - a], '°'),
      e: `Le troisième angle fait ${180 - a - b}°, son angle extérieur 180 − ${180 - a - b} = ${a + b}°. Raccourci : l’angle extérieur égale la somme des deux angles éloignés.` }
  }

  // ---- Raisonner -------------------------------------------------------------

  function suites(n, A) {
    let termes, suivant, regle, faux
    if (n === 1) {
      const d = A.ent(2, 12); const u = A.ent(1, 30)
      termes = [0, 1, 2, 3, 4].map((i) => u + i * d); suivant = u + 5 * d
      regle = `On ajoute ${d} à chaque fois.`; faux = [suivant + 1, suivant - d + 1, suivant + d]
    } else if (n === 2) {
      if (A.pile()) {
        const k = A.choisir([2, 3]); const u = A.ent(1, 5)
        termes = [0, 1, 2, 3].map((i) => u * k ** i); suivant = u * k ** 4
        regle = `On multiplie par ${k} à chaque fois.`; faux = [termes[3] + (termes[3] - termes[2]), suivant + k, suivant * k]
      } else {
        const d = A.ent(3, 9); const u = A.ent(60, 99)
        termes = [0, 1, 2, 3, 4].map((i) => u - i * d); suivant = u - 5 * d
        regle = `On enlève ${d} à chaque fois.`; faux = [suivant - 1, suivant + d, suivant - d]
      }
    } else if (n === 3) {
      const t = A.choisir(['ecarts', 'carres', 'triangulaires'])
      if (t === 'ecarts') {
        const u = A.ent(1, 10); const d0 = A.ent(1, 4)
        termes = [u]; for (let i = 0; i < 4; i++) termes.push(termes[i] + d0 + i)
        suivant = termes[4] + d0 + 4
        regle = `Les écarts grandissent de 1 : +${d0}, +${d0 + 1}, +${d0 + 2}, +${d0 + 3}, donc +${d0 + 4}.`; faux = [termes[4] + d0 + 3, termes[4] * 2, suivant + 1]
      } else if (t === 'carres') {
        const s = A.ent(1, 5)
        termes = [0, 1, 2, 3, 4].map((i) => (s + i) ** 2); suivant = (s + 5) ** 2
        regle = `Ce sont les carrés : ${s}², ${s + 1}², … donc ${s + 5}² = ${suivant}.`; faux = [termes[4] + (termes[4] - termes[3]), suivant + 1, 2 * (s + 5)]
      } else {
        termes = [1, 3, 6, 10, 15]; suivant = 21
        regle = 'On ajoute 2, puis 3, puis 4, puis 5 : donc + 6. Ce sont les nombres triangulaires (des billes rangées en triangle).'; faux = [20, 25, 30]
      }
    } else if (n === 4) {
      if (A.pile()) {
        const a = A.ent(1, 9); const b = A.ent(20, 40); const da = A.ent(2, 5); const db = A.ent(2, 5)
        termes = [a, b, a + da, b - db, a + 2 * da, b - 2 * db]; suivant = a + 3 * da
        regle = `Deux suites entremêlées : une place sur deux on ajoute ${da} (${a}, ${a + da}, ${a + 2 * da}…), l’autre on enlève ${db}.`; faux = [b - 3 * db, suivant + 1, termes[5] + da]
      } else {
        const k = A.choisir([2, 3]); const d = A.ent(1, 4); const u = A.ent(1, 4)
        termes = [u]; for (let i = 0; i < 4; i++) termes.push(i % 2 === 0 ? termes[i] * k : termes[i] + d)
        suivant = termes[4] * k
        regle = `On alterne : × ${k}, puis + ${d}, puis × ${k}… Le suivant est un × ${k}.`; faux = [termes[4] + d, suivant + d, termes[4] * k + 1]
      }
    } else {
      if (A.pile()) {
        const a = A.ent(1, 4); const b = A.ent(a, 6)
        termes = [a, b]; for (let i = 2; i < 6; i++) termes.push(termes[i - 1] + termes[i - 2])
        suivant = termes[5] + termes[4]
        regle = `Chaque nombre est la somme des deux précédents : ${termes[4]} + ${termes[5]} = ${suivant}. (C’est la règle de la suite de Fibonacci.)`; faux = [termes[5] * 2, termes[5] + (termes[5] - termes[4]), suivant + 1]
      } else {
        const u = A.ent(1, 5)
        termes = [u]; for (let i = 0; i < 4; i++) termes.push(termes[i] * 2 + 1)
        suivant = termes[4] * 2 + 1
        regle = `On double puis on ajoute 1 : ${termes[4]} × 2 + 1 = ${suivant}.`; faux = [termes[4] * 2, suivant + 2, termes[4] + (termes[4] - termes[3])]
      }
    }
    return { q: `Quel nombre vient ensuite ?  ${termes.map(fmt).join(' ; ')} ; …`, r: nombres(suivant, faux), e: regle }
  }

  function estimation(n, A) {
    const arrondi = (x) => { const p = 10 ** Math.floor(Math.log10(Math.abs(x))); return Math.round(x / p) * p }
    let q, vrai, e
    if (n === 1) {
      const a = A.ent(2, 9) * 100 + A.ent(-4, 4); const b = A.ent(1, 9) * 10 + A.ent(-2, 2)
      vrai = a + b; q = `${a} + ${b}, environ ?`
      e = `On arrondit : ${a} ≈ ${arrondi(a)} et ${b} ≈ ${arrondi(b)}, donc environ ${arrondi(a) + arrondi(b)} (exactement ${a + b}).`
      const juste = arrondi(a) + arrondi(b)
      return { q, r: propositions(`environ ${fmt(juste)}`, [`environ ${fmt(juste * 10)}`, `environ ${fmt(Math.round(juste / 10))}`, `environ ${fmt(arrondi(a) * arrondi(b))}`]), e }
    }
    const P = (x) => `environ ${fmt(x)}`
    let juste
    if (n === 2) {
      const a = A.choisir([20, 30, 40, 50]) + A.choisir([-2, -1, 1, 2]); const b = A.choisir([20, 30, 50]) + A.choisir([-1, 1])
      juste = arrondi(a) * arrondi(b); vrai = a * b
      q = `${a} × ${b}, environ ?`; e = `${a} ≈ ${arrondi(a)} et ${b} ≈ ${arrondi(b)} : ${arrondi(a)} × ${arrondi(b)} = ${juste} (exactement ${vrai}).`
    } else if (n === 3) {
      const d = A.choisir([20, 30, 40, 50]); const k = A.choisir([10, 20, 30]); const a = d * k + A.ent(-9, 9); const dd = d + A.choisir([-1, 1])
      juste = k; vrai = a / dd
      q = `${a} ÷ ${dd}, environ ?`; e = `${a} ≈ ${d * k} et ${dd} ≈ ${d} : ${d * k} ÷ ${d} = ${k} (exactement ${fmt(vrai)}).`
    } else if (n === 4) {
      const x = A.choisir([0.48, 0.52, 0.26, 0.24, 0.98]); const y = A.choisir([2030, 3980, 1990, 6010])
      const xr = x > 0.9 ? 1 : x > 0.4 ? 0.5 : 0.25; const yr = arrondi(y)
      juste = xr * yr; vrai = x * y
      q = `${fmt(x)} × ${fmt(y)}, environ ?`; e = `${fmt(x)} ≈ ${fmt(xr)} et ${fmt(y)} ≈ ${fmt(yr)} : ${fmt(xr)} × ${fmt(yr)} = ${fmt(juste)} (exactement ${fmt(vrai)}). Multiplier par un nombre plus petit que 1 fait diminuer.`
    } else {
      const v = A.choisir([60, 80, 90, 110, 130]); const h = A.ent(2, 5); const dist = v * h + A.ent(-9, 9)
      juste = h; vrai = dist / v
      return { q: `${dist} km à ${v} km/h de moyenne, environ combien d’heures ?`, r: propositions(`environ ${h} h`, [`environ ${h * 10} h`, `environ ${h + 2} h`, `environ ${Math.max(1, h - 2)} h`]),
        e: `${dist} ≈ ${v * h} et ${v * h} ÷ ${v} = ${h} : environ ${h} h. Avant tout calcul, avoir l’ordre de grandeur évite les réponses absurdes.` }
    }
    return { q, r: propositions(P(juste), [P(juste * 10), P(juste / 10), P(juste * 2)]), e }
  }

  function problemes(n, A) {
    if (n === 1) {
      const a = A.ent(3, 19) + A.choisir([0, 0.5, 0.2, 0.8]); const b = A.ent(2, 14) + A.choisir([0, 0.5, 0.3]); const billet = A.choisir([20, 50])
      if (a + b >= billet) return problemes(1, A)
      const r = billet - a - b
      return { q: `Tu achètes un article à ${eur(a)} € et un autre à ${eur(b)} €. Tu paies avec ${billet} €. On te rend ?`, r: nombres(r, [billet - a + b, a + b, r + 1], '€'),
        e: `Total : ${eur(a)} + ${eur(b)} = ${eur(a + b)} €. Rendu : ${billet} − ${eur(a + b)} = ${eur(r)} €. Pour vérifier, on compte comme le commerçant : de ${eur(a + b)} jusqu’à ${billet}.` }
    }
    if (n === 2) {
      const x = A.ent(5, 40) * 5; const k = A.choisir([2, 3])
      const total = x + x + k * x
      return { q: `${total} € sont partagés entre trois personnes. Deux reçoivent la même part, la troisième ${k === 2 ? 'le double' : 'le triple'}. Combien reçoit l’une des deux premières ?`,
        r: nombres(x, [total / 3, k * x, total / (k + 1)].map((v) => Math.round(v * 100) / 100), '€'),
        e: `On compte en parts : 1 + 1 + ${k} = ${k + 2} parts. Une part = ${total} ÷ ${k + 2} = ${x} €. (La troisième reçoit ${k * x} €.)` }
    }
    if (n === 3) {
      const fils = A.ent(4, 14); const k = A.choisir([3, 4]); const m = 2
      // Dans t ans : k·fils + t = m·(fils + t)  →  t = (k − m)·fils / (m − 1)
      const t = (k - m) * fils
      return { q: `Une mère a ${k} fois l’âge de son fils. Dans ${t} ans, elle aura le double de son âge. Quel âge a le fils ?`,
        r: nombres(fils, [t, fils + t, k * fils], 'ans'),
        e: `Fils : x, mère : ${k}x. Dans ${t} ans : ${k}x + ${t} = 2 × (x + ${t}), donc ${k}x + ${t} = 2x + ${2 * t}, soit ${k - 2}x = ${t} et x = ${fils}. Vérification : ${k * fils + t} = 2 × ${fils + t}.` }
    }
    if (n === 4) {
      const dep = A.ent(6, 14) * 60 + A.ent(0, 59); const duree = A.ent(1, 4) * 60 + A.ent(5, 55)
      const arr = dep + duree
      const h = (m) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
      const erreur = (Math.floor(arr / 60) - Math.floor(dep / 60)) * 100 + ((arr % 60) - (dep % 60)) // calcul « en base 10 »
      const faux = [h(duree + 60), h(duree - 10 > 0 ? duree - 10 : duree + 10), `${Math.floor(erreur / 100)} h ${String(Math.abs(erreur % 100)).padStart(2, '0')}`]
      return { q: `Un train part à ${h(dep)} et arrive à ${h(arr)}. Durée du trajet ?`, r: propositions(h(duree), faux, [h(duree + 5), h(duree - 5)]),
        e: (() => {
          const pleine = Math.ceil(dep / 60) * 60
          const derniere = Math.floor(arr / 60) * 60
          if (derniere < pleine) return `De ${h(dep)} à ${h(arr)} : ${duree} min = ${h(duree)}.`
          const m = (pleine - dep) + (arr - derniere)
          return `On compte par étapes : de ${h(dep)} à ${h(pleine)}, ${pleine - dep} min ; de ${h(pleine)} à ${h(derniere)}, ${(derniere - pleine) / 60} h ; de ${h(derniere)} à ${h(arr)}, ${arr - derniere} min. Total : ${(derniere - pleine) / 60} h + ${m} min = ${h(duree)}. Une heure fait 60 minutes, pas 100 : on ne soustrait pas les heures comme des nombres.`
        })() }
    }
    const notes = [A.ent(8, 16), A.ent(8, 16), A.ent(8, 16)]; const cible = A.ent(11, 14)
    const besoin = 4 * cible - notes.reduce((s, x) => s + x, 0)
    if (besoin < 0 || besoin > 20) return problemes(5, A)
    return { q: `Tes notes : ${notes.join(', ')}. Quelle note au 4e devoir pour avoir ${cible} de moyenne ?`, r: nombres(besoin, [cible, 3 * cible - notes.reduce((s, x) => s + x, 0) + cible, Math.round((cible * 4 - notes[0]) / 3)]),
      e: `Pour ${cible} de moyenne sur 4 devoirs, il faut ${cible} × 4 = ${4 * cible} points en tout. Tu en as ${notes.reduce((s, x) => s + x, 0)}. Il manque ${besoin}.` }
  }

  // ---- Catalogue -------------------------------------------------------------

  const THEMES = [
    { id: 'calcul', nom: 'Calcul' },
    { id: 'college', nom: 'Maths du collège' },
    { id: 'geometrie', nom: 'Géométrie' },
    { id: 'raisonner', nom: 'Raisonner' },
  ]
  const COMPETENCES = [
    { id: 'tables', theme: 'calcul', nom: 'Tables de multiplication', f: tables },
    { id: 'mental', theme: 'calcul', nom: 'Additions et soustractions', f: mental },
    { id: 'multiplier', theme: 'calcul', nom: 'Multiplier de tête', f: multiplier, pre: ['tables'] },
    { id: 'diviser', theme: 'calcul', nom: 'Diviser', f: diviser, pre: ['tables'] },
    { id: 'priorites', theme: 'college', nom: 'Priorités de calcul', f: priorites },
    { id: 'relatifs', theme: 'college', nom: 'Nombres négatifs', f: relatifs },
    { id: 'fractions', theme: 'college', nom: 'Fractions', f: fractions, pre: ['tables', 'diviser'] },
    { id: 'pourcentages', theme: 'college', nom: 'Pourcentages', f: pourcentages, pre: ['fractions', 'multiplier'] },
    { id: 'proportionnalite', theme: 'college', nom: 'Proportionnalité', f: proportionnalite, pre: ['multiplier', 'fractions'] },
    { id: 'equations', theme: 'college', nom: 'Équations', f: equations, pre: ['priorites', 'relatifs'] },
    { id: 'puissances', theme: 'college', nom: 'Puissances et racines', f: puissances, pre: ['multiplier', 'tables'] },
    { id: 'pythagore', theme: 'geometrie', nom: 'Pythagore', f: pythagore, pre: ['puissances', 'mental', 'multiplier'] },
    { id: 'thales', theme: 'geometrie', nom: 'Thalès', f: thales, pre: ['fractions', 'proportionnalite'] },
    { id: 'aires', theme: 'geometrie', nom: 'Aires, périmètres, volumes', f: aires, pre: ['multiplier', 'puissances'] },
    { id: 'angles', theme: 'geometrie', nom: 'Angles', f: angles, pre: ['mental'] },
    { id: 'suites', theme: 'raisonner', nom: 'Suites logiques', f: suites },
    { id: 'estimation', theme: 'raisonner', nom: 'Ordres de grandeur', f: estimation, pre: ['mental', 'multiplier'] },
    { id: 'problemes', theme: 'raisonner', nom: 'Problèmes', f: problemes },
  ]
  const PALIERS = 5

  function generer(id, palier, alea) {
    const c = COMPETENCES.find((x) => x.id === id)
    if (!c) throw new Error('compétence inconnue : ' + id)
    const n = Math.min(PALIERS, Math.max(1, Math.round(palier) || 1))
    const A = outils(alea || Math.random)
    // Une réponse juste doit être unique : on retire si un générateur s'est mal tiré.
    for (let essai = 0; essai < 20; essai++) {
      const ex = c.f(n, A)
      if (ex.r.length === 4 && new Set(ex.r).size === 4 && ex.r.every((x) => typeof x === 'string' && !/NaN|Infinity|undefined/.test(x))) {
        return Object.assign(ex, { q: grouper(ex.q), e: grouper(ex.e), c: id, n })
      }
    }
    throw new Error('générateur en échec : ' + id + ' palier ' + n)
  }

  // Le palier suit la personne : deux justes de suite font monter, deux erreurs
  // de suite font descendre. Pas de score : seulement « où reprendre ».
  function apres(etat, juste) {
    const e = Object.assign({ niv: 1, suite: 0, vus: 0, justes: 0, err: 0 }, etat || {})
    e.vus++
    if (juste) {
      e.justes++
      e.suite = e.suite > 0 ? e.suite + 1 : 1
      if (e.suite >= 2 && e.niv < PALIERS) { e.niv++; e.suite = 0 }
    } else {
      e.err++
      e.suite = e.suite < 0 ? e.suite - 1 : -1
      if (e.suite <= -2 && e.niv > 1) { e.niv--; e.suite = 0 }
    }
    e.t = Date.now()
    return e
  }

  // Pour une compétence, le prérequis le plus fragile : celui où la personne a le
  // palier le plus bas, parmi ceux déjà travaillés. Null si rien n'est à revoir.
  function prerequisFaible(id, memoire) {
    const c = COMPETENCES.find((x) => x.id === id)
    const liste = (c && c.pre || []).map((p) => ({ p, e: memoire[p] })).filter((x) => x.e && x.e.vus >= 2 && x.e.niv <= 3)
    if (!liste.length) return null
    liste.sort((a, b) => a.e.niv - b.e.niv)
    return COMPETENCES.find((x) => x.id === liste[0].p)
  }

  racine.EXERCICES = { THEMES, COMPETENCES, PALIERS, generer, apres, fmt, prerequisFaible }
})(typeof window !== 'undefined' ? window : globalThis)
