# Horizon Ouvert

**Voir clairement. Discerner sereinement. Garder le cap.**

Nous mesurons beaucoup de choses.
Nos pas. Nos tâches. Nos dépenses. Nos rendez-vous.
Pourtant, il est possible de perdre de vue l'essentiel.

Horizon Ouvert n'a pas été conçu pour optimiser une personne.
Il a été conçu pour l'aider à discerner.

Santé. Relations. Temps. Finances. Responsabilités. Croissance. Vie spirituelle.

Non pas pour obtenir une meilleure note.
Mais pour garder le cap.

**Observer. Discerner. Ajuster.**

---

## Démarrer

Prérequis : Node 22, un projet [Supabase](https://supabase.com) en région UE.

1. **Base de données.** Dans Supabase → SQL Editor, exécuter `supabase/migrations/20261107120000_socle.sql` (ou `npx supabase db push` avec la CLI liée au projet). Chaque nouveau compte reçoit automatiquement son profil, les 7 domaines et les indicateurs par défaut.
2. **Connexion par lien magique.** Supabase → Authentication → URL Configuration : `Site URL` = l'URL Cloudflare Pages, et ajouter `http://localhost:3000/app` et `https://<projet>.pages.dev/app` aux redirections autorisées.
3. **Variables.** Copier `.env.example` en `.env` et renseigner l'URL et la clé `anon` (Settings → API).
4. `npm install && npm run dev`, puis ouvrir http://localhost:3000.

## Déployer sur Cloudflare Pages

Relier ce dépôt à un projet Cloudflare Pages : commande de build `npm run build`, dossier de sortie `dist`, variable `NODE_VERSION=22`, et les deux variables `NUXT_PUBLIC_SUPABASE_*` pour la production **et** les aperçus. Chaque push sur `main` met en ligne ; chaque pull request a son aperçu.

## Vérifier

```bash
npm run typecheck
npm run test:unit   # dates, en fuseau Europe/Paris
npm run test:db     # migrations + RLS + signaux sur un Postgres local
npm run test:e2e    # parcours complet dans un navigateur (faux Supabase en mémoire)
```

La conception complète est dans le [document de conception](https://claude.ai/artifact/1nveEgsqES2NdawGsZQvWR) ; les règles de travail dans `CLAUDE.md`.

## Importer les données de Routine Tracker

Une fois la base créée et ta première connexion faite (ton uuid est dans Supabase > Authentication > Users) :

```bash
node scripts/import-routine-tracker.mjs --user <ton-uuid> > import.sql   # API de Routine Tracker sur localhost:8787
```

Colle ensuite `import.sql` dans l'éditeur SQL de Supabase. Rejouable sans doublon. Importe poids, patrimoine et journal spirituel ; le patrimoine remplace la générosité (3 indicateurs au plus par domaine).

## Le Hub (VR, prototype)

Une tour de contrôle calme, avec des portails vers les salles. Page WebXR (A-Frame) servie telle quelle depuis `vr/hub/` (déclaré dans `nitro.publicAssets`), jouable dans le navigateur d'un Quest comme sur ordinateur, sans store.

- Ouvrir `https://<projet>.pages.dev/hub/` (ou `http://localhost:3000/hub/` en local). Sur le casque : bouton **VR** en bas à droite, viser avec la manette, gâchette pour entrer dans un portail.
- `#actualites`, `#exercer` ou `#test` à la fin de l'adresse ouvre directement une salle.
- **Actualités** : `/api/actualites` lit des flux RSS publics (franceinfo, Le Monde, RFI, Courrier international, The Conversation, Le Monde Sciences), garde 3 titres par rubrique (France, Monde, Comprendre) et les met en cache 30 minutes. Pas de défilement infini : 9 titres, c'est assez. Un titre déjà affiché ne revient pas pendant 3 jours (mémoire du navigateur) : la visite suivante montre les suivants, ou « Tu es à jour ».
  Présentées comme un journal : une page de **une** (le titre le plus récent, de préférence un article lisible ou avec vidéo), puis trois colonnes sur papier. Un article se lit dans le casque page par page quand le flux publie le texte (`content:encoded`), sinon son résumé ; un bouton **Vidéo** apparaît quand le flux annonce une vidéo (`enclosure`, `media:content`, lien YouTube). Les flux sont relus toutes les 10 minutes.
- **Tour de contrôle** : au centre du Hub, un pupitre à trois lignes (à lire, à apprendre, à regarder) tirées de tes titres neufs, de ton historique d'Apprendre et de ta roue. Chaque ligne ouvre la salle correspondante.
- **Silence, Les 7 domaines, Le Cap, Observatoire** : Silence = une minute sans rien faire ; Les 7 domaines = une roue de la vie (importance et satisfaction de 1 à 5 par domaine, sans note globale, notes gardées dans le navigateur) qui montre où un domaine important est peu nourri ; Le Cap = la devise et une question à la fois ; Observatoire = des fenêtres sur des caméras publiques, qui s'ouvrent dans un onglet.
- **Apprendre** : faire le point sur sa culture générale. Séries de 12 questions (banque dans `vr/hub/savoirs.js` : 96 questions, 6 domaines × 3 niveaux, chaque question avec son explication), carte « où j'en suis » par domaine sans note globale, questions ratées reprises en premier à la visite suivante, une question sue ne revient pas avant un mois, un « savoir du jour ». Pour ajouter une question : une ligne dans `savoirs.js`, avec un `id` nouveau qui ne changera plus.
- **S'exercer** : calcul, maths du collège, géométrie et raisonnement, sans fin. Rien n'est écrit à l'avance : `vr/hub/exercices.js` fabrique chaque exercice (nombres tirés au hasard, réponse juste calculée, trois réponses fausses tirées des erreurs réelles : retenue oubliée, calcul de gauche à droite, dénominateurs additionnés…) et sa méthode. 18 compétences (tables, calcul mental, division, priorités, relatifs, fractions, pourcentages, proportionnalité, équations, puissances, Pythagore avec figure, Thalès, aires et volumes, angles, suites logiques, ordres de grandeur, problèmes), 5 paliers chacune : deux justes de suite font monter, deux erreurs redescendre. Après une erreur, un autre exercice du même type suit tout de suite. Une carte « où j'en suis » par compétence (cinq points), sans note globale ni série. Pour ajouter une compétence : une fonction dans `exercices.js` et une ligne dans `COMPETENCES` ; `tests/unit/exercices.spec.ts` vérifie chaque palier sur des centaines de tirages.
- **Une classe** (leçon du jour au tableau, la même que dans Apprendre) et **Une gare** (tableau des départs avec les titres du moment, heure réelle) : des pièces fermées, sans la tour autour.
- Le Hub n'appelle pas Supabase : l'historique d'Apprendre et les paliers de S'exercer restent dans le navigateur du casque (`localStorage`), et n'est jamais réécrit s'il n'a pas pu être lu.
