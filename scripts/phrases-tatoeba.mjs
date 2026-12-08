// Fabrique vr/hub/langues-phrases.js : les phrases anglais-français de la salle Langues.
//
// Source : le jeu de 1 000 paires français-anglais tiré de Tatoeba (novembre 2018)
// et publié dans le dépôt LASER de Facebook Research. Tatoeba est sous licence
// CC BY 2.0 FR : on doit citer Tatoeba, ce que fait la salle.
// (Le site de Tatoeba n'est pas joignable depuis le bac à sable où ce script a
// été écrit ; ce miroir sur GitHub l'est. Version figée par son commit.)
//
// On garde les phrases courtes (8 mots anglais au plus), on écarte les
// traductions fausses ou guindées, la violence et les grossièretés, les
// doublons qui ne changent que le pronom, puis on range du plus simple au
// plus difficile (longueur, puis mots les plus rares).
//
// Usage : node scripts/phrases-tatoeba.mjs

import { writeFileSync } from 'node:fs'

const COMMIT = 'd7e2544234c1d2a7076280944bdc2637f98ef3c2'
const BASE = `https://raw.githubusercontent.com/facebookresearch/LASER/${COMMIT}/data/tatoeba/v1/tatoeba.fra-eng`
const MOTS_MAX = 8

// Le français sonne faux (« quiconque », « qui que ce soit » traduisent mot à mot « anyone »).
const FRANCAIS_GUINDE = /quiconque|qui que ce soit|qui que ce fut|quelconques/i
// Thèmes écartés : violence, mort, grossièretés, clichés.
const ECARTES = /\b(kill|killed|shoot|shot|shooting|dead|die|died|death|murder\w*|bullets?|burqa|fuck\w*|shit|freaking|stupid\w*|pathetic|fat|hates? me|religions?|starved|cancer|jaw|prison|girl)\b/i
// Relu à la main : traduction fausse, approximative, avec une faute, ou phrase sans intérêt.
const RELUES = new Set([
  'What is it?', 'It won\'t work.', 'I\'m not scared.', 'You\'re in luck.', 'Nobody was home.',
  'There\'s nobody home.', 'No one is home.', 'Act like a man.', 'We were wasted.', 'I\'m actually a mutt.',
  'Are you from Urumqi?', 'Let\'s play this Sunday.', 'Nobody appreciates me.', 'Cool story, bro.',
  'Wash the writing table.', 'I get the picture now.', 'Tom has a bald spot.', 'Give me back my bag.',
  'Why do people use indirectness?', 'We should\'ve stayed at home.', 'He doesn\'t altogether trust me.',
  'Cinderella had two wicked stepsisters.', 'The building is under construction.', 'She made an abrupt answer.',
  'Where is my Meerschaum pipe?', 'Bearing can be unbearable.', 'Two in distress make sorrow less.',
  'He said that he had written.', 'This text is not a translated text.', 'I studied around the clock.',
  'Take the elevator to the fifth floor.', 'She absented herself from the lesson.', 'We got all the materials together.',
  'Nothing is obvious.', 'I don\'t want to bother you.', 'Everybody\'s having a good time.', 'Unless it rains, I will go, too.',
  'Sometimes he can be a strange guy.', 'He and I are like-minded.', 'My father usually comes home at six.',
  'What was that song you were singing?', 'I have to drink.', 'Tom screamed like a woman.', 'Tom eats like a pig.',
  'Tom cried like a baby.', 'The Germans are very crafty.', 'You never have class or what?!',
  'Just leave me alone. You\'re pathetic.', 'Foreign people intrigue me.', 'She sold some apples at the market.',
  'I\'m no use to anyone.', 'We\'re better off without you.', 'I persuaded her to be at home.',
  'Tomorrow is Saturday, February 5th, 2011.', 'I\'m very fat.', 'I\'ve upset you.', 'He decided on that.',
  'Nobody can beat me.', 'I could tutor you.', 'Wash the writing table.', 'I am going shopping.',
  'He idles away his time.', 'We all strive for success.', 'I showed him my deepest regret.',
  'Is the chairman going to resign?', 'Theoretically, I\'m doing math.', 'Uh... How\'s that working?',
  'Uh, now it\'s really weird...', 'I can but wait.', 'Didn\'t anyone tell you?', 'Didn\'t anyone question you?',
  'Do you trust anyone?', 'Does anyone care?', 'Did anyone miss me?', 'Is anyone here yet?', 'Is anyone on board?',
  'Anybody see you?', 'Anybody in here?', 'Is anybody there?', 'Is anybody hurt?', 'Is anybody else scared?',
  'That\'s my line!', 'Are we mad squirrels?', 'I will stay here till three o\'clock.', 'We have to split.',
  'It was really cheap.', 'Must I stay in bed?', 'She has a great interest in music.', 'That is somewhat explained at the end.',
  'I\'ll drop if I don\'t sit down.', 'Nobody was able to suggest a solution.', 'You may still be in luck.',
  'What kind of man are you?', 'I\'m gonna shoot him.', 'I\'m going to tell everybody.', 'I wish you all good luck.',
  'As if it weren\'t enough already!', 'Everybody in the audience sang along.', 'The field was rank with weeds.',
  'We felt the earth tremble.', 'I\'m getting tired of your complaints.', 'Do you have trouble sleeping at night?',
  'She was having a hard time swimming.', 'He strongly cried out asking for help.', 'Tomorrow, he will land on the moon.',
  'Life is hard, but I am harder.', 'Everybody at school hates me.', 'Nobody invited me to the party.',
  'Is anyone going to eat that?', 'Does anybody have a can opener?', 'Is anyone else home?', 'Nobody heard the bell ring.',
  'I didn\'t mean to hurt anyone.', 'I should have kept my mouth shut.', 'He should have kept his mouth shut.',
  'She should have kept her mouth shut.', 'You should have kept your mouth shut.', 'You should\'ve kept your mouth shut.',
  'I never should\'ve left you.', 'I didn\'t know anyone was there.', 'I don\'t know where you live.',
])

async function lire(langue) {
  const r = await fetch(`${BASE}.${langue}`)
  if (!r.ok) throw new Error(`${langue} : HTTP ${r.status}`)
  return (await r.text()).split('\n')
}

const mots = (s) => s.toLowerCase().match(/[a-z']+/g) || []
const [fr, en] = await Promise.all([lire('fra'), lire('eng')])
const frequence = new Map()
for (const s of en) for (const m of mots(s)) frequence.set(m, (frequence.get(m) || 0) + 1)

const vues = new Set()
const phrases = []
for (let i = 0; i < en.length; i++) {
  const e = (en[i] || '').trim()
  const f = (fr[i] || '').trim()
  if (!e || !f || mots(e).length > MOTS_MAX) continue
  if (FRANCAIS_GUINDE.test(f) || ECARTES.test(e) || RELUES.has(e) || /Muiriel/.test(e)) continue
  // « I/He/She/You should have kept… » : une seule suffit.
  const cle = e.toLowerCase().replace(/^(i|you|he|she|we|they)\b/, '_').replace(/[^a-z_ ]/g, '')
  if (vues.has(cle)) continue
  vues.add(cle)
  phrases.push([e, f])
}
const rarete = (e) => Math.min(...mots(e).map((m) => frequence.get(m) || 1))
phrases.sort((a, b) => mots(a[0]).length - mots(b[0]).length || rarete(b[0]) - rarete(a[0]))

const js = `/* Phrases de la salle Langues. Fichier généré par scripts/phrases-tatoeba.mjs : ne pas modifier à la main.
 *
 * Source : Tatoeba (https://tatoeba.org), phrases et traductions écrites par ses
 * contributeurs bénévoles, sous licence CC BY 2.0 FR
 * (https://creativecommons.org/licenses/by/2.0/fr/). Sélection de novembre 2018
 * publiée par le projet LASER (github.com/facebookresearch/LASER, commit ${COMMIT.slice(0, 7)}),
 * puis triée et relue pour Horizon Ouvert.
 *
 * Chaque entrée : [anglais, français], de la plus simple à la plus difficile.
 */
;(function (racine) {
  racine.PHRASES_TATOEBA = {
    source: 'Tatoeba',
    lien: 'https://tatoeba.org',
    licence: 'CC BY 2.0 FR',
    phrases: ${JSON.stringify(phrases, null, 0).replace(/\],\[/g, '],\n      [')},
  }
})(typeof window !== 'undefined' ? window : globalThis)
`
writeFileSync(new URL('../vr/hub/langues-phrases.js', import.meta.url), js)
console.log(`${phrases.length} phrases écrites dans vr/hub/langues-phrases.js`)
