/* Le menu texte du Hub : tout ce que la scène permet, sans la scène.
 *
 * Le Hub est une scène 3D (canvas) : au clavier, avec un lecteur d'écran ou
 * simplement sans aimer glisser la souris, on ne peut pas y viser un portail.
 * Ici, une liste ordinaire de boutons, rangée par familles comme les portails,
 * un bouton « Le Hub » toujours visible dans une salle, et l'aide du premier pas,
 * qu'on peut fermer pour de bon.
 *
 * Ne fait rien au casque : en VR, la page HTML n'est pas affichée.
 * Lit window.HUB (hub.js) et ses évènements hub:pret, hub:salle, hub:avis.
 */
;(function () {
  'use strict'

  const CLE_AIDE = 'horizon-ouvert.aide.v1'
  const $ = (id) => document.getElementById(id)
  const barre = $('barre')
  const btnHub = $('btn-hub')
  const btnMenu = $('btn-menu')
  const ou = $('ou')
  const menu = $('menu')
  const liste = $('menu-familles')
  const aide = $('aide')
  const avis = $('avis')
  if (!barre || !menu) return

  // ---- L'aide du premier pas --------------------------------------------------
  // Fermée une fois, elle ne revient plus (sauf « Revoir l'aide » dans le menu).
  // Sinon elle s'efface d'elle-même quelques secondes après le premier geste.
  let aideFermee = false
  try { aideFermee = localStorage.getItem(CLE_AIDE) === 'fermee' } catch (e) { /* stockage indisponible */ }
  function montrerAide() {
    aide.hidden = false
    aide.classList.remove('discret')
  }
  function fermerAide(pourDeBon) {
    aide.classList.add('discret')
    setTimeout(() => { if (aide.classList.contains('discret')) aide.hidden = true }, 1200)
    if (pourDeBon) {
      try { localStorage.setItem(CLE_AIDE, 'fermee') } catch (e) { /* tant pis : elle reviendra */ }
    }
  }
  if (!aideFermee) {
    montrerAide()
    let prevu = 0
    const effacer = (ev) => {
      if (prevu || (ev.target && ev.target.closest && ev.target.closest('#aide'))) return
      prevu = setTimeout(() => fermerAide(false), 8000)
    }
    ;['pointerdown', 'keydown', 'touchstart'].forEach((t) => window.addEventListener(t, effacer, { passive: true }))
  }
  $('aide-fermer').addEventListener('click', () => fermerAide(true))
  $('menu-aide').addEventListener('click', (ev) => { ev.preventDefault(); fermerMenu(); montrerAide() })

  // ---- La liste des activités -------------------------------------------------
  function construireListe() {
    const H = window.HUB
    if (!H || liste.childElementCount) return
    for (const f of H.familles()) {
      const titre = document.createElement('h3')
      titre.textContent = f.nom
      const ul = document.createElement('ul')
      for (const p of f.portails) {
        const li = document.createElement('li')
        const b = document.createElement('button')
        b.type = 'button'
        b.dataset.salle = p.id
        b.textContent = p.lien ? p.nom + ' ↗' : p.nom
        const sous = document.createElement('small')
        sous.textContent = p.lien ? p.sous + ' · un autre site, dans un nouvel onglet' : p.sous
        b.appendChild(sous)
        b.addEventListener('click', () => {
          fermerMenu(true)
          if (p.lien) H.ouvrirLien(p.lien)
          else H.allerA(p.id)
        })
        li.appendChild(b)
        ul.appendChild(li)
      }
      liste.append(titre, ul)
    }
  }

  function ouvrirMenu() {
    construireListe()
    menu.hidden = false
    btnMenu.setAttribute('aria-expanded', 'true')
    const ici = menu.querySelector('[aria-current="page"]') || menu.querySelector('li button')
    if (ici) ici.focus()
  }
  function fermerMenu(sansFocus) {
    if (menu.hidden) return
    menu.hidden = true
    btnMenu.setAttribute('aria-expanded', 'false')
    if (!sansFocus) btnMenu.focus()
  }
  btnMenu.addEventListener('click', () => (menu.hidden ? ouvrirMenu() : fermerMenu()))
  $('menu-fermer').addEventListener('click', () => fermerMenu())
  btnHub.addEventListener('click', () => { if (window.HUB) window.HUB.allerA('hub') })
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !menu.hidden) { ev.preventDefault(); fermerMenu() }
  })
  // Un clic dans la scène referme la liste.
  document.addEventListener('pointerdown', (ev) => {
    if (!menu.hidden && !menu.contains(ev.target) && !barre.contains(ev.target)) fermerMenu(true)
  })

  // ---- Où l'on est ------------------------------------------------------------
  function surSalle(id, nom) {
    const auHub = id === 'hub'
    btnHub.hidden = auHub
    ou.textContent = auHub ? 'Le Hub' : nom
    menu.querySelectorAll('li button').forEach((b) => {
      if (b.dataset.salle === id) b.setAttribute('aria-current', 'page')
      else b.removeAttribute('aria-current')
    })
  }
  window.addEventListener('hub:salle', (ev) => surSalle(ev.detail.id, ev.detail.nom))
  window.addEventListener('hub:pret', (ev) => { construireListe(); surSalle(ev.detail.id, ev.detail.nom) })
  if (window.HUB) { construireListe(); surSalle(window.HUB.salle(), window.HUB.nom(window.HUB.salle())) }

  // ---- Un mot passager (salle inconnue…) -------------------------------------
  let finAvis = 0
  window.addEventListener('hub:avis', (ev) => {
    avis.textContent = ev.detail.texte
    avis.hidden = false
    clearTimeout(finAvis)
    finAvis = setTimeout(() => { avis.hidden = true }, 6000)
  })
})()
