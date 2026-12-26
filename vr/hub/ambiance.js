/* Les sons d'ambiance du Hub : un fond sonore discret par salle.
 *
 * - Les sons sont dans /hub/sons/ ; leur origine et leur licence sont notées,
 *   fichier par fichier, dans vr/hub/sons/LICENCES.md.
 * - Le son reste doux et ne sert qu'à poser le lieu. Le Silence reste silencieux.
 * - Un seul interrupteur (« Son ») ; le choix est retenu dans ce navigateur.
 * - Quand la page est cachée (casque retiré, onglet changé), tout s'arrête :
 *   le son ne retient personne.
 *
 * Le navigateur n'autorise le son qu'après un premier geste (clic, gâchette,
 * touche) : jusque-là, on note seulement la salle où l'on est.
 */
/* global AFRAME */
(function () {
  'use strict'

  // Salle → son. Absent ou null : pas de son.
  const SONS = {
    hub: 'vent',
    frise: 'horloge',
    carriere: 'piece',
    langues: 'terrasse',
    domaines: 'ruisseau',
    sante: 'ruisseau',
    observatoire: 'nuit',
    actualites: 'matin',
    apprendre: 'feu',
    reperage: 'feu',
    classe: 'piece',
    gare: 'gare',
    exercer: 'pluie',
    cap: 'vagues',
    entrainement: 'piece',
    patrimoine: 'vent',
    udemy: 'feu',
    dessin: 'ruisseau',
    silence: null,
  }
  // Volume de chaque son (0 à 1), à l'oreille : plus bas là où l'on lit ou calcule.
  const VOLUMES = { vent: 0.5, ruisseau: 0.45, nuit: 0.4, matin: 0.4, feu: 0.45, piece: 0.35, gare: 0.45, pluie: 0.35, vagues: 0.55, horloge: 0.35, terrasse: 0.35 }
  const VOLUME_GENERAL = 0.6
  const FONDU = 2.0 // secondes, entre deux salles
  const CLE = 'horizon-ouvert.son.v1'

  // Le format que ce navigateur lit le mieux en boucle (Ogg Vorbis raccorde sans blanc).
  const EXT = (() => {
    try { return new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? '.ogg' : '.mp3' } catch (e) { return '.mp3' }
  })()

  let actif = lirePreference()
  let ctx = null
  let general = null
  let salle = null
  let courant = null // { nom, source, gain }
  const tampons = {} // nom → Promise<AudioBuffer>
  const abonnes = []

  function lirePreference() {
    try { return localStorage.getItem(CLE) !== 'coupe' } catch (e) { return true }
  }
  function ecrirePreference() {
    try { localStorage.setItem(CLE, actif ? 'doux' : 'coupe') } catch (e) { /* tant pis : le choix vaut pour cette visite */ }
  }

  function demarrerContexte() {
    if (ctx) return ctx
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    general = ctx.createGain()
    general.gain.value = VOLUME_GENERAL
    general.connect(ctx.destination)
    return ctx
  }

  function charger(nom) {
    if (!tampons[nom]) {
      tampons[nom] = fetch('/hub/sons/' + nom + EXT)
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer() })
        .then((donnees) => new Promise((ok, ko) => ctx.decodeAudioData(donnees, ok, ko)))
        .catch((e) => { delete tampons[nom]; throw e })
    }
    return tampons[nom]
  }

  function eteindre(piste) {
    if (!piste) return
    const t = ctx.currentTime
    piste.gain.gain.cancelScheduledValues(t)
    piste.gain.gain.setValueAtTime(piste.gain.gain.value, t)
    piste.gain.gain.linearRampToValueAtTime(0, t + FONDU)
    piste.source.stop(t + FONDU + 0.05)
  }

  // Met le bon son pour la salle courante, en fondu.
  async function accorder() {
    if (!ctx || ctx.state === 'closed') return
    const nom = actif ? SONS[salle] || null : null
    if (courant && courant.nom === nom) return
    eteindre(courant)
    courant = null
    if (!nom) return
    const voulu = nom
    let tampon
    try { tampon = await charger(nom) } catch (e) { return } // pas de son plutôt qu'une erreur
    // Entre-temps, on a pu changer de salle ou couper le son.
    if ((actif ? SONS[salle] || null : null) !== voulu || (courant && courant.nom === voulu)) return
    const source = ctx.createBufferSource()
    source.buffer = tampon
    source.loop = true
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(general)
    // Départ à un endroit au hasard : on ne réentend pas toujours le même début.
    source.start(0, Math.random() * tampon.duration)
    gain.gain.linearRampToValueAtTime(VOLUMES[nom] || 0.4, ctx.currentTime + FONDU)
    eteindre(courant)
    courant = { nom, source, gain }
  }

  // Premier geste : on a enfin le droit de jouer du son.
  function geste() {
    if (!actif) return
    if (!demarrerContexte()) return
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume()
    accorder()
  }
  ;['pointerdown', 'keydown', 'touchend'].forEach((t) => window.addEventListener(t, geste, { passive: true }))

  // Page cachée : silence complet. Page revenue : on reprend si le son est actif.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) ctx.suspend()
    else if (actif) ctx.resume()
  })

  // Sur ordinateur, M coupe ou remet le son.
  // Pas quand on tape du texte (le mot de l'atelier de police, par exemple).
  window.addEventListener('keydown', (ev) => {
    const cible = ev.target
    const saisie = cible && (cible.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName))
    if (saisie || ev.ctrlKey || ev.metaKey || ev.altKey) return
    if (ev.key === 'm' || ev.key === 'M') basculer()
  })

  function basculer() {
    actif = !actif
    ecrirePreference()
    if (actif) geste()
    else if (ctx) {
      accorder()
      // Une fois le fondu fini, on met le son en veille (moins de batterie au casque).
      setTimeout(() => { if (!actif && ctx) ctx.suspend() }, (FONDU + 0.3) * 1000)
    }
    abonnes.forEach((f) => f(actif))
    return actif
  }

  window.Ambiance = {
    // À appeler à chaque entrée dans une salle.
    salle(id) {
      salle = id
      if (ctx && ctx.state !== 'closed') accorder()
    },
    basculer,
    actif: () => actif,
    // Pour mettre à jour un interrupteur affiché.
    surChangement(f) { abonnes.push(f) },
    // Pour les tests : ce qui joue en ce moment.
    etat: () => ({ actif, salle, son: courant && courant.nom, contexte: ctx && ctx.state }),
    SONS,
  }

  // Entrer dans le casque est un geste : le son peut partir.
  if (typeof AFRAME !== 'undefined') {
    const scene = document.querySelector('a-scene')
    if (scene) scene.addEventListener('enter-vr', geste)
  }
})()
