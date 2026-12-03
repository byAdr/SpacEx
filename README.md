# Mission Namib

Site de la Nuit de l’Info 2026. Le parcours de démonstration relie le camp du Namib à une vérification sur la Lune, via un test radio et une décision à l’ISS. Il fonctionne sans clé externe ni appel API.

## Démarrer

Prérequis de développement **Node.js 24 LTS**, **npm** et **PHP 8.3 ou ultérieur**. Placez-vous à la racine du dépôt.

```sh
npm ci
npm run build
php -S 127.0.0.1:8000 -t public
```

Ouvrez http://127.0.0.1:8000/. Pour reconstruire les fichiers en continu, lancez `npm run build:watch` dans un second terminal. Sous Windows, utilisez les mêmes commandes avec `npm.cmd` si PowerShell bloque `npm.ps1`. Le serveur intégré est prévu pour le développement. En déploiement, configurez `public/` comme racine du site PHP et livrez le dossier généré `public/assets/`.

```sh
npm run lint
npm test
php -l public/index.php
```

Pour vérifier le parcours dans le navigateur, cochez la radio au camp, démarrez le raid, simulez un signal, choisissez un protocole à l’ISS et validez la vérification lunaire. Rechargez la page pour vérifier la reprise, activez « Vue légère », puis recommencez la mission. L’étape revient au camp et le réglage de vue est conservé.

## Où travailler

| Branche | Dossiers |
| --- | --- |
| `feat/preparation` | `src/features/camp/` et `src/features/equipement/` pour la préparation et Decathlon |
| `feat/cockpit` | `src/features/cockpit/`, `src/features/qg/` et `packages/litha-loader/` |
| `feat/navigation-3d` | `src/features/exploration/`, `src/features/mascotte/` et `src/scene/` |
| `feat/iss-lune` | `src/features/iss/`, `src/features/lune/`, `app/services/` et `public/api/cards.php` |

`public/index.php` sert le document PHP, `app/` contient le gabarit commun et le lecteur de manifeste, `src/styles/` porte les styles partagés, `src/mission/` le store, `src/data/` le scénario de démonstration commun et `tests/` les vérifications. Placez les médias servis tels quels dans `public/media/`.

Coordonnez en PR les changements apportés à `public/index.php`, `app/layout.php`, `app/assets.php`, `src/main.js`, `src/router.js`, `src/mission/`, `src/data/`, `src/styles/`, aux configurations npm/Vite/ESLint et à leurs tests. Décrivez les effets sur les quatre branches quand un contrat change.

## Raccorder une vue

Chaque route `#/exploration`, `#/camp`, `#/cockpit`, `#/qg`, `#/iss`, `#/lune` et `#/equipement` a un dossier dans `src/features/`. PHP charge son `view.php` dans un gabarit HTML. Le routeur insère ce gabarit et importe `index.js` à l’ouverture. Gardez un titre `<h2 tabindex="-1">` pour le focus après navigation. Les styles propres à la vue peuvent être importés depuis son module.

Par exemple, ajoutez `<p data-sortie></p>` dans `camp/view.php`, puis ajoutez ceci à la fonction `mount` de `camp/index.js`.

```js
const sortie = root.querySelector('[data-sortie]');
const afficher = ({ state }) => {
  sortie.textContent = `Durée de sortie : ${state.durationMinutes} min.`;
};
afficher(mission.getSnapshot());
mission.subscribe(afficher, { signal });
```

`mount({ root, mission, signal })` s’exécute après l’insertion du HTML. En quittant la vue ou en réinitialisant la mission, le routeur annule le signal. Passez-le à `subscribe`, `addEventListener` ou `fetch`. Pour une minuterie ou une carte, enregistrez `signal.addEventListener('abort', dispose, { once: true })`. Après une opération asynchrone qui ne prend pas de signal, vérifiez `signal.aborted` avant de modifier le DOM ou d’allouer des ressources.

Le cockpit peut charger Leaflet et ses styles depuis son module de carte. L’exploration peut importer `src/scene/` sur demande, avec Three.js importé par le moteur. Utilisez `preferences.lightView` pour choisir le rendu. L’API CGI répond actuellement avec HTTP 501. La démonstration utilise uniquement le scénario local.

## Contrat de mission

`getSnapshot()` renvoie `state` et `preferences` en lecture seule, ainsi que `canDepart` et `persistent`. L’état de version 1 contient l’étape `stage`, la durée `durationMinutes`, les contrôles `checks` par identifiant, les occurrences `tasks` par clé `id:échéance`, la `position` simulée, `lastSignalAt`, le statut de `contact`, les `alerts` par identifiant, le `journal`, `radioTest`, `lunarProtocol` et `lunarCheckDone`. Les horodatages et échéances sont des millisecondes depuis l’époque Unix. Les identifiants de données sont stables et en minuscules ASCII, avec chiffres et tirets.

- Camp → Namib via `depart()` après validation des contrôles critiques avec `setCheck(id, checked)`. `setDuration(minutes)` règle la durée avant le départ.
- Namib → ISS via `recordRadioTest(incidentId, result)`, avec `received` ou `missed`.
- ISS → Lune via `chooseProtocol(protocolId)`. `completeLunarCheck()` valide la vérification issue du protocole choisi.
- Le cockpit et le QG partagent `recordTask(id, dueAt, status)`, `updatePosition(locationId, at)`, `recordSignal(at)`, `updateContact(status, at)` et `reportAlert(id, message, at)`. Les tâches acceptent `pending`, `done` et `missed`. Le contact accepte `active`, `paused`, `pending`, `answered` et `unanswered`.

`subscribe((snapshot, event) => …, { signal })` fournit un désabonnement. Le journal et la mascotte peuvent consommer les mêmes événements `{ id, type, at, detail }`. Types partagés par le parcours et le suivi : `check.changed`, `duration.changed`, `task.changed`, `stage.changed` (départ), `position.updated`, `signal.received`, `contact.changed`, `alert.raised`, `radio.tested` (entrée à l’ISS), `protocol.chosen` (entrée sur la Lune) et `lunar.check.completed`. Une action refusée renvoie `false` et n’émet aucun événement.

La mission et les préférences ont chacune une clé `localStorage` versionnée et reviennent aux valeurs initiales si leur sauvegarde est illisible ou incompatible. Si le stockage est bloqué, le site garde l’état en mémoire. `setLightView(boolean)` persiste la préférence seule et notifie avec `event === null`. `reset()` remet l’état à zéro et émet `mission.reset` hors journal.
