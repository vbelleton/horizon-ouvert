/* Entraînement : des situations de la vie, découpées en étapes courtes à répéter.
 *
 * Pas de score, pas de série : on lit une étape, on la dit à voix haute, on passe
 * à la suivante. Une fin claire : « C’est assez pour aujourd’hui ».
 * Chargé avant hub.js, qui construit la salle à partir de window.ENTRAINEMENT.
 */
(function () {
  'use strict'

  window.ENTRAINEMENT = [
    {
      titre: 'Un entretien d’embauche',
      situation: 'Tu arrives pour un entretien. Tu veux être clair et calme.',
      etapes: [
        'Arrive cinq minutes en avance. Salue en souriant.',
        'Présente-toi en une phrase : qui tu es, ce que tu sais faire.',
        'Si une question est difficile, dis ce que tu ne sais pas encore, puis ce que tu ferais pour l’apprendre.',
        'Pose une question sur le poste, puis remercie.',
      ],
    },
    {
      titre: 'Un désaccord avec un proche',
      situation: 'Quelqu’un te dit quelque chose qui te heurte.',
      etapes: [
        'Respire, et laisse la phrase entière se finir.',
        'Dis ce que tu ressens, sans reprocher : « je me sens… quand… ».',
        'Cherche le point d’accord, même petit.',
        'Propose une suite concrète, ou accepte de reparler plus tard.',
      ],
    },
    {
      titre: 'Prendre la parole devant un groupe',
      situation: 'Tu dois dire quelque chose à plusieurs personnes.',
      etapes: [
        'Avant de commencer, pose les pieds au sol et respire.',
        'Dis ton idée principale en une seule phrase.',
        'Donne un exemple concret, tiré de ta vie.',
        'Termine en remerciant, sans t’excuser.',
      ],
    },
    {
      titre: 'Une consultation médicale',
      situation: 'Tu vas voir un médecin et tu veux qu’il comprenne bien.',
      etapes: [
        'Écris par avance ta question principale, en une ligne.',
        'Dis depuis quand, où, et comment cela se manifeste.',
        'Demande ce qu’il faut faire, et pourquoi.',
        'Répète la consigne avec tes mots pour être sûr de l’avoir comprise.',
      ],
    },
  ]
})()
