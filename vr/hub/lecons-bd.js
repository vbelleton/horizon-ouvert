/* Carnet de l'atelier BD : une leçon de bande dessinée et un exercice à faire sur la toile.
 * Une leçon par jour (la suivante d'un appui). Pas de compteur, pas de progression :
 * on apprend un geste, on le pratique, on emporte sa planche.
 * Chargé avant hub.js.
 */
(function () {
  'use strict'
  window.LECONS_BD = [
    { t: 'Le sens de lecture', l: 'On lit une planche de gauche à droite, puis de haut en bas, en Z. Les bulles suivent le même ordre : celle qui parle en premier se place en haut à gauche.', e: 'Deux personnages se répondent dans une case : place leurs deux bulles dans le bon ordre.' },
    { t: 'Les plans', l: 'Le plan d’ensemble montre le lieu, le plan moyen montre le personnage en entier, le gros plan montre le visage et l’émotion.', e: 'Trois cases en bande : un lieu, puis un personnage, puis son visage en gros plan.' },
    { t: 'L’ellipse', l: 'Entre deux cases, le temps passe et le lecteur imagine ce qui manque. C’est l’ellipse : on ne montre que l’avant et l’après.', e: 'En deux cases : un verre posé au bord d’une table, puis le verre cassé par terre.' },
    { t: 'La queue de la bulle', l: 'La queue pointe vers la bouche de celui qui parle. Une pensée prend un nuage et des petits ronds, un cri prend des éclats.', e: 'Une case, trois personnages : l’un parle, l’autre pense, le dernier crie.' },
    { t: 'Le récitatif', l: 'Le récitatif est un encadré de narrateur, souvent en haut de la case. Il dit le temps ou le lieu : « Le lendemain… », « Pendant ce temps… ».', e: 'Écris un récitatif au-dessus d’une case, sans bulle, avec Texte.' },
    { t: 'La taille de la case', l: 'Une grande case fait durer le moment, le lecteur s’y attarde. Des cases étroites qui se suivent accélèrent le rythme.', e: 'Gabarit « 1 grande + 2 » : un paysage calme dans la grande, une action rapide dans les deux petites.' },
    { t: 'Le mouvement', l: 'Quelques traits derrière un objet suffisent à montrer qu’il bouge. L’onomatopée (VLAN, PLOUF) se dessine comme une image, pas comme un texte.', e: 'Dessine une balle qui roule avec ses lignes de vitesse, et le bruit qu’elle fait.' },
    { t: 'La silhouette', l: 'Un bon personnage se reconnaît à sa seule silhouette, remplie de noir. Une forme simple et marquée (rond, triangle, carré) aide beaucoup.', e: 'Trois personnages en silhouette noire, avec Remplir : chacun doit se reconnaître.' },
    { t: 'Les expressions', l: 'Les sourcils et la bouche portent presque toute l’émotion. Sourcils levés : surprise ; froncés : colère ; tombants : tristesse.', e: 'Quatre visages ronds : joie, colère, surprise, tristesse.' },
    { t: 'Le champ-contrechamp', l: 'Dans un dialogue, on alterne le point de vue : une case sur l’un, la suivante sur l’autre. Chacun garde toujours le même côté de l’image.', e: 'Quatre cases de dialogue : A regarde vers la droite, B vers la gauche, sans jamais les inverser.' },
    { t: 'La couleur d’ambiance', l: 'Une couleur dominante pose l’ambiance d’une scène : bleus pour la nuit et le calme, orangés pour la chaleur ou le danger.', e: 'Remplis toutes les cases d’une planche avec des nuances d’une seule couleur.' },
    { t: 'L’épaisseur du trait', l: 'Un trait épais rapproche, un trait fin éloigne. Les premiers plans s’encrent plus gras que le décor du fond.', e: 'Un personnage au pinceau gros devant, une maison au pinceau fin derrière.' },
    { t: 'La dernière case', l: 'La dernière case d’une planche porte la chute : une surprise, une question, un regard. Elle donne envie de tourner la page.', e: 'Termine une planche de trois cases par une chute qui surprend.' },
  ]
})()
