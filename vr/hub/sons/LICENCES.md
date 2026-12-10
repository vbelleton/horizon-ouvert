# Sons d'ambiance du Hub : origine et licence de chaque fichier

Vérifié fichier par fichier le 27 novembre 2026.

Aucun de ces fichiers n'est un enregistrement. Tous sont **calculés** par
`scripts/sons-ambiance.py` à partir de bruit et de sinusoïdes, sans aucun
échantillon ni extrait venu d'ailleurs. Ils appartiennent donc au projet et sont
placés dans le domaine public : **CC0 1.0**
(https://creativecommons.org/publicdomain/zero/1.0/deed.fr). Aucune attribution
n'est due, aucune restriction ne s'applique.

Chaque son existe en deux formats, `.ogg` (lu en priorité, il boucle sans blanc)
et `.mp3` (pour les navigateurs qui ne lisent pas l'Ogg). Les deux viennent du
même calcul.

| Fichier | Salle | Ce qu'on entend | Fabriqué par | Licence |
| --- | --- | --- | --- | --- |
| `vent.ogg`, `vent.mp3` | Le hall, Patrimoine | Un vent doux en haut de la tour | `vent()` | CC0 1.0 |
| `ruisseau.ogg`, `ruisseau.mp3` | Les 7 domaines, Dessiner | Un ruisseau dans un jardin | `ruisseau()` | CC0 1.0 |
| `nuit.ogg`, `nuit.mp3` | Observatoire | Une nuit dehors, des grillons au loin | `nuit()` | CC0 1.0 |
| `matin.ogg`, `matin.mp3` | Actualités | Un matin calme, quelques oiseaux | `matin()` | CC0 1.0 |
| `feu.ogg`, `feu.mp3` | Apprendre, Suivi Udemy | Un feu de cheminée | `feu()` | CC0 1.0 |
| `piece.ogg`, `piece.mp3` | Une classe, Entraînement | Une pièce calme, une fenêtre sur la cour | `piece()` | CC0 1.0 |
| `gare.ogg`, `gare.mp3` | Une gare | Un grand hall, un train au loin | `gare()` | CC0 1.0 |
| `pluie.ogg`, `pluie.mp3` | S'exercer | Une pluie fine sur la fenêtre | `pluie()` | CC0 1.0 |
| `vagues.ogg`, `vagues.mp3` | Le Cap | La mer, des vagues | `vagues()` | CC0 1.0 |
| `horloge.ogg`, `horloge.mp3` | La frise | Une grande salle de musée, une pendule lente | `horloge()` | CC0 1.0 |
| `terrasse.ogg`, `terrasse.mp3` | Langues | Une terrasse de café, une rumeur sans mots, une tasse | `terrasse()` | CC0 1.0 |

La salle Silence n'a volontairement aucun son.

## Ajouter ou remplacer un son par un vrai enregistrement

Règles, à suivre pour chaque fichier :

1. Licence acceptée : **CC0** ou domaine public de préférence ; **CC BY** possible
   si l'on cite l'auteur ici. Jamais **NC** (pas d'usage commercial) ni **ND**
   (pas de modification : on coupe et on boucle les sons). Éviter **SA** pour ne
   pas lier le reste du projet.
2. Lire la licence sur la page du fichier lui-même (Wikimedia Commons, Freesound…),
   pas sur une liste ou un moteur de recherche.
3. Ajouter une ligne au tableau : fichier, salle, source (adresse de la page),
   auteur, licence exacte avec sa version, date de vérification.
4. Garder un son court (30 à 60 s), mono, et le faire boucler sans à-coup.
