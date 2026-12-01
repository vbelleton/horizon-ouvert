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
  function nouveauTrait(couleur) {
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(MAX_POINTS * 3)
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setDrawRange(0, 0)
    const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(couleur), transparent: true, opacity: 0.95 })
    return { ligne: new THREE.Line(geo, mat), n: 0, dernier: null }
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

  AFRAME.registerComponent('trait-manette', {
    init() {
      this.trait = null
      this.enfonce = false
      this.onDown = () => {
        if (!window.__hub || window.__hub.salles() !== 'dessin') return
        // Un bouton visé a la priorité : on ne commence pas de trait sur lui.
        const r = this.el.components.raycaster
        const vise = !!(r && r.intersectedEls && r.intersectedEls.some((e) => e.classList.contains('cliquable')))
        if (vise) return
        const calque = calques[actif]
        if (!calque.visible) return // calque caché : on ne dessine pas dedans
        const groupe = groupeDe(actif)
        if (!groupe) return
        this.enfonce = true
        this.trait = nouveauTrait(window.DESSIN.couleur)
        groupe.add(this.trait.ligne)
      }
      this.onUp = () => { this.enfonce = false; this.trait = null }
      this.el.addEventListener('triggerdown', this.onDown)
      this.el.addEventListener('triggerup', this.onUp)
    },
    tick() {
      if (!this.enfonce || !this.trait) return
      const t = this.trait
      if (t.n >= MAX_POINTS) { this.enfonce = false; return } // trait trop long : on s'arrête
      const p = new THREE.Vector3()
      this.el.object3D.getWorldPosition(p)
      const racine = document.getElementById('salle-dessin').object3D
      racine.worldToLocal(p)
      if (t.dernier && t.dernier.distanceTo(p) < PAS_MIN) return
      const pos = t.ligne.geometry.attributes.position
      pos.setXYZ(t.n, p.x, p.y, p.z)
      t.n++
      pos.needsUpdate = true
      t.ligne.geometry.setDrawRange(0, t.n)
      t.dernier = p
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
    calqueActif() { return calques[actif] },
    calqueSuivant() {
      actif = (actif + 1) % calques.length
      return calques[actif]
    },
    basculerVisible() {
      const c = calques[actif]
      c.visible = !c.visible
      if (c.groupe) c.groupe.visible = c.visible
      return c
    },
    couleurSuivante() {
      const i = COULEURS.indexOf(window.DESSIN.couleur)
      window.DESSIN.couleur = COULEURS[(i + 1) % COULEURS.length]
      return window.DESSIN.couleur
    },
    // Efface les traits du calque actif seulement.
    effacer() {
      const c = calques[actif]
      if (!c.groupe) return
      c.groupe.children.slice().forEach((l) => { c.groupe.remove(l); l.geometry.dispose(); l.material.dispose() })
    },
  }
})()
