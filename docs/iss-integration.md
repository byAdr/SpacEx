# Niveau « Casino orbital » (ISS)

Niveau 3D autonome : une salle d’arcade dans un module de l’ISS. Le joueur y va **quand il veut et dans l’ordre qu’il veut** : pas de mission imposée. Cinq machines utilisent toutes les mêmes jetons d’entraînement (sans valeur) et apprennent quelque chose de vrai sur la station :

Chaque machine tient en **un seul geste** : un gros bouton dans le panneau, la scène 3D montre le résultat.

| Machine | Le geste | Ce qu’on apprend |
| --- | --- | --- |
| 🃏 Cartes d’incident | Choisir A, B ou C. Le croupier donne un conseil… qui est parfois un **bluff** (+1 jeton si tu ne le suis pas et que tu as juste). Main de 3 cartes. | Les bons réflexes face à de vrais incidents (fuite du Soyouz 2018, casque inondé de Parmitano 2013, alarme ammoniac 2015, aile solaire déchirée 2007, débris 2021, test radio du Namib) |
| 🎰 Machine à sous solaire | « Jouer », puis « Stop » arrête les rouleaux un par un. Deux ☀️ : gagné. | Orbite de 90 min, ailes solaires qui suivent le Soleil |
| 🎡 Roulette sans gravité | Toucher une couleur : la roue tourne, la bille décide. Probabilités et avantage de la banque affichés. | Gravité artificielle : g = ω²r |
| 🦾 Pince robotique | La pince va et vient ; « Attraper » la fait descendre sur le cargo. | Capture de cargos par Canadarm2 |
| 🎲 Protocole lunaire | Toucher un protocole : le jeton est posé, avec les **cotes** du croupier. | Choix du protocole radio que la base lunaire vérifiera |

Quand les cinq machines sont réussies : « Jackpot orbital », pluie de jetons et bilan Namib → ISS → Lune.

Ce document décrit le niveau tel qu’il est branché dans le site : on y entre depuis l’orbite en cliquant sur l’ISS, puis sur le point « Casino orbital ».

## Accès et lancement

Utilisez Node.js 24 et PHP 8.3 ou plus récent (avec l’extension cURL pour l’IA en ligne).

```sh
npm ci
npm run build
php -S 127.0.0.1:8000 -t public
```

Ouvrez http://127.0.0.1:8000/iss, ou passez par l’orbite : ISS → « Casino orbital ». Route interne `#/station`, chemin `/iss` (`public/iss/index.php`), chargée à la demande par `src/main.js` derrière le loader Litha, qui suit le chargement réel des modèles. « ← Retour en orbite » revient à `#/iss`. Options dans l’adresse :

- `?seed=1234` rejoue exactement la même partie (mêmes rouleaux, même vitesse de roulette, même dérive du cargo, mêmes cartes).
- `?radio=recu` ou `?radio=absent` simule le résultat du test radio du Namib pour une démo.
- `?seed=777` passe la salle en mode doré (easter egg).

Vérifications : `npm run lint`, `npm test` (Vitest), `npm run test:php` (API PHP) et `npm run build`.

## L’IA : le croupier

Elle a deux étages, et le jeu marche entièrement sans réseau.

1. **Croupier local** (`src/mission/croupier.js`, toujours actif) :
   - suit ce que le joueur maîtrise par thème avec un **traçage bayésien des connaissances** (BKT) ;
   - choisit l’incident suivant là où le joueur est le plus faible, explique pourquoi (« Pourquoi cette carte ? ») et règle la difficulté (niveaux 1 à 3) ;
   - **bluffe** de temps en temps (il annonce une mauvaise réponse ; plus le joueur maîtrise le thème, plus il bluffe) ;
   - calcule les **cotes** de la table du protocole à partir de toute la partie (test du Namib, cartes, énergie de la machine à sous, pince), par un petit calcul bayésien.
2. **Groq en option** : s’il a une clé, un modèle de langage réécrit le texte de la carte (situation, 3 choix, explications) à partir de l’incident réel choisi par le croupier. Le croupier garde la main sur le choix de l’incident, le niveau, le bluff et l’ordre des réponses. La réponse est validée côté serveur (schéma JSON strict, longueurs, balises retirées) ; en cas d’échec, la carte locale est utilisée. Un badge indique toujours la source : « IA Groq » ou « IA locale ».

### Clé Groq : chaque joueur colle la sienne

Le bouton **🔑 Clé Groq** ouvre une fenêtre où le joueur colle sa propre clé (`gsk_…`, créée sur https://console.groq.com/keys).

- La clé reste **dans le navigateur** : `sessionStorage` si la case « garder jusqu’à la fermeture de l’onglet » est cochée, sinon en mémoire seulement.
- Elle est envoyée au PHP dans l’en-tête `X-Groq-Key` à chaque demande de carte. Le serveur la transmet à Groq et ne l’écrit **nulle part** (ni fichier, ni journal, ni réponse).
- Sans clé, clé refusée, quota atteint ou réseau coupé : repli sur le croupier local, avec un message clair.

⚠️ **Écart avec AGENTS.md** : AGENTS.md prévoit une clé Groq en variable d’environnement du serveur. Ici, la clé vient d’abord du joueur. La variable d’environnement reste prise en charge : si l’en-tête est absent, `app/cards.php` lit `GROQ_API_KEY` (et `GROQ_MODEL`, par défaut `openai/gpt-oss-20b`). N’écrivez jamais de clé dans un fichier du dépôt.

### API PHP

`POST {base}/api/cards.php` (fichier `public/api/cards.php`, logique dans `app/cards.php` ; sur Vercel, `api/cards.php` à la racine reprend le même fichier).

- Corps JSON de 2 Ko au plus : `{ "incident": "soyouz-fuite", "level": 2, "seed": 1234 }`.
- Réponse : `{ "mode": "ia", "card": { … } }` ou `{ "mode": "repli", "error": "no_key" }` (codes : `no_key`, `bad_key`, `rate_limited`, `quota`, `timeout`, `upstream`, `invalid_output`, `unavailable`, `server`, `bad_request`, `method`).
- Limite : 12 demandes par minute et par adresse IP (hachée, fichier temporaire).

Sur un hébergement sans PHP, le niveau marche quand même : la demande échoue et le croupier local prend le relais.

## Fichiers du niveau

| Chemin | Rôle |
| --- | --- |
| `src/features/iss/issPreview.js` | **Point d’entrée** : `createIss`. Construit la page, charge la scène 3D à la demande, affiche les crédits. |
| `src/features/iss/flow.js` | La salle : en-tête (jetons, clé, son), machines en accès libre, fenêtre de la clé Groq, jackpot, easter eggs. |
| `src/features/iss/games.js` | Les 5 machines. |
| `src/features/iss/aiCards.js` | Clé côté navigateur, appel à l’API, fusion carte IA + croupier. |
| `src/features/iss/scenario.js` | Tirages avec graine (`createRandom`, `seedFrom`) et physique des machines. |
| `src/features/iss/sound.js` | Sons générés par Web Audio (aucun fichier audio). |
| `src/features/iss/base.css`, `iss.css` | Tous les styles, limités à `.camp.iss` et à ses enfants. |
| `src/scene/iss.js`, `src/scene/issModels.js` | Scène Three.js et objets générés dans le moteur (module, machines, roulette, cartes, bras, cargo…). |
| `src/mission/croupier.js` | L’IA locale (règles pures, testées). |
| `src/mission/issStore.js` | Sauvegarde du niveau et écriture du protocole partagé. |
| `src/data/iss.json` | Données : machines, incidents sourcés, protocoles, réglages. |
| `app/cards.php`, `public/api/cards.php`, `api/cards.php` | API des cartes Groq (facultative). |
| `Assets/earth.glb`, `Assets/astronaute-leger.glb`, `Assets/Voting machine by jeremy - aT0tlNvHr4f.glb`, `Assets/Drill by Kay Lousberg - 8uBbH7Dvmb.glb`, `Assets/Casino by Poly by Google - ch4RRNmqTUI.glb`, `Assets/CREDITS.md` | Les 5 modèles GLB utilisés (environ 1,1 Mo) et leurs crédits : Terre, croupier, borne de la machine à sous, tête de la pince, pupitre « Casino ». Chemins fixés dans `MODELS` et `import.meta.glob` de `src/scene/iss.js`. Sans eux, des formes générées prennent le relais (sauf le pupitre, purement décoratif). |
| `tests/iss.test.js`, `tests/cards.test.php` | Tests du croupier, de la sauvegarde, des tirages, de la fusion IA et de l’API PHP. |

La seule dépendance d’exécution est `three@0.187.0`. Le build attend Vite 8 (`import.meta.glob` avec `?url`).

## Branchement dans le site

- `src/navigation.js` : route `#/station` ↔ `/iss`.
- `src/main.js` : `createIss(homepage, { onBack, backLabel })` est importé à la demande ; `iss.show({ onProgress })` alimente le loader Litha, `iss.hide()` arrête le rendu, les animations des machines et libère WebGL.
- `src/features/exploration/view.php` et `index.js` : le point de l’ISS « Casino orbital » mène à `/iss` et garde le loader ouvert jusqu’à la scène prête.
- `createIss` ajoute une `<section class="camp iss">` masquée, en plein écran. `base.css` reprend la base des autres niveaux, limitée à `.camp.iss`, et ne touche pas au camp ni à la Lune.

## Contrat avec le Namib et la Lune

Les trois niveaux partagent le `localStorage` du même navigateur.

- **Lu** dans `mission-namib:state` : `radioTest === 'received'` (ou l’entrée de journal `radio-test`), écrit par le Namib. Affiché à la table du protocole et utilisé par les cotes.
- **Écrit** dans `mission-namib:state` : `lunarProtocol = { id, at }` quand le joueur confirme sa mise à la table du protocole. Ids : `double-canal`, `relais-orbital`, `balise-auto`, exactement ceux de `moon.json`. Les autres clés de l’objet sont conservées, et `src/mission/store.js` garde ce `lunarProtocol` quand le camp réenregistre son état (sauf « Recommencer la mission »).
- **Progression de l’ISS** : clé à part `mission-namib:iss`. « ↺ Recommencer » (deux appuis) n’efface que celle-ci. Son coupé : `mission-namib:iss-son`.

## Contrats à respecter

- **Pas d’argent réel** : jetons sans valeur, rien à acheter ; si le joueur tombe à 0, la banque lui en redonne 3. La roulette affiche les probabilités et l’avantage de la banque.
- **Accessibilité** : chaque action est un vrai bouton du panneau, utilisable au clavier ; les résultats passent par des régions `role="status"`. La ligne des rouleaux défile aussi en texte.
- **Sans WebGL** : le niveau reste jouable dans le panneau, avec « Réessayer ».
- **Mouvement réduit** : `prefers-reduced-motion` coupe les animations de caméra, la pluie de jetons et le mode apesanteur.
- **Responsive** : en portrait, la caméra élargit son champ au lieu de sortir du module ; l’en-tête se compacte.
- **Échelle** : « Représentation hors échelle » reste affiché.

## Easter eggs

- Code Konami (↑ ↑ ↓ ↓ ← → ← → B A) : gravité zéro pour toute l’interface.
- `?seed=777` : salle dorée et 7️⃣7️⃣7️⃣.
- Dé flottant 🎲 : un vrai fait sur l’ISS à chaque clic.
- Avatar du jeton : toucher le badge des jetons (fusée, Terre, Lune…).

## Crédits et licences

Voir `Assets/CREDITS.md`. Les modèles en CC BY (Terre, astronaute) gardent leur crédit visible dans la page (bloc « Crédits et sources »). Les incidents citent leur source (NASA, ESA, Space.com) sous chaque explication.
