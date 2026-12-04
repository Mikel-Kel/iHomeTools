# Contrat multi-environnements HomeTools

**Version : 1.10.1** — 2026-12-04
**Statut : en vigueur**

Ce document est la référence unique pour tout le refactoring multi-environnements (proxy, scripts AppleScript, PWA/WebApp). En cas de divergence entre le code et ce contrat, c'est le contrat qui fait foi : on corrige le code, ou on fait évoluer le contrat d'abord (voir §0).

---

## 0. Gouvernance et versionnement

- **Copie canonique** : repo `hometools-proxy`, fichier `contracts/MULTI_ENV_CONTRACT.md`.
- **Fichiers compagnons** : `environments.schema.json` et `environments.example.json`, toujours à côté du contrat.
- **Copies** : identiques, dans `contracts/` du repo frontend (PWA) et dans `docs/` du repo backend (AppleScript). L'en-tête de version doit être le même partout. Le repo PWA étant public, ni ce contrat ni ses fichiers compagnons ne contiennent d'IP, d'identifiants ou de secrets réels.
- **Règle d'or** : on modifie le contrat **avant** le code, dans un commit dédié qui met à jour le §12 (journal).
- **Versionnement sémantique** :
  - **PATCH** : clarification rédactionnelle, sans effet sur le code.
  - **MINOR** : ajout rétrocompatible (nouveau champ optionnel, nouvel endpoint, nouvelle capacité avec défaut `false`, nouveau code d'erreur).
  - **MAJOR** : suppression, renommage ou changement de sens d'un élément existant. Pendant une transition MAJOR, le proxy accepte N et N-1 ; la PWA refuse de démarrer si le MAJOR du proxy diffère du sien (§5.4).

---

## 1. Vocabulaire

| Terme | Définition |
|---|---|
| **Environnement** (`envId`) | Univers de production isolé : données, BdD, buckets, dossiers, événements, diagnostics. Format : `^[a-z][a-z0-9-]{1,31}$`. Valeurs v1 : `hometools`, `fantoine`. |
| **Appareil** | Machine membre du tailnet, identifiée par son IP Tailscale (`100.x.y.z`). Un appareil appartient à exactement un environnement. |
| **Propriétaire** (`owner`) | Personne à qui appartient un appareil. Identifiant stable, propre à l'environnement, format `^[a-z][a-z0-9-]{1,29}$`. Plusieurs appareils peuvent avoir le même propriétaire ; il ne change pas quand un appareil est remplacé. |
| **Serveur** | L'appareil qui héberge proxy, BdD et scripts. |
| **Profil** | Description d'un environnement dans `environments.json` (§3). |
| **Capacité** | Droit fonctionnel booléen attaché à un environnement (§3.4). |

---

## 2. Invariants (non négociables)

- **I1 — Résolution unique.** L'environnement d'une requête est déterminé **uniquement par le proxy**, à partir de l'IP Tailscale de l'appareil (§4). Aucun client ne peut choisir ni forcer un environnement : aucun paramètre, en-tête ou champ `env` envoyé par un client n'est jamais pris en compte.
- **I2 — Pas de défaut.** Un appareil inconnu, une requête sans provenance Tailscale ou un environnement désactivé reçoivent un refus (403). Il n'existe aucun environnement « par défaut ».
- **I3 — Isolation totale.** Aucune ressource d'un environnement n'est lisible ou modifiable depuis un autre : buckets S3, schéma MySQL, dossiers locaux, événements, diagnostics, coffre de secrets PWA, stockage navigateur.
- **I4 — Pas de valeur en dur.** Aucun chemin, bucket, schéma ou identifiant de dossier n'est codé en dur dans le code. Tout provient du profil. Exceptions : l'emplacement du fichier `environments.json` lui-même (§3.1) et l'emplacement du code, commun à tous les environnements (dossier des scripts compilés et de leurs bibliothèques).
- **I5 — Secrets hors configuration.** Aucun secret dans `environments.json` ni dans un repo (§7).
- **I6 — Capacités appliquées côté serveur.** Une capacité absente vaut `false`. Le proxy et les scripts appliquent les capacités ; l'interface ne fait que les refléter.
- **I7 — Environnement explicite côté scripts.** Tout script backend reçoit l'environnement en argument : `envId`, ou la configuration d'exécution qui le porte (§9.1). Absence ou valeur inconnue : erreur immédiate, jamais de défaut.
- **I8 — Non-régression.** Tant que l'environnement `fantoine` n'est pas activé (phase P4, §11), le comportement de `hometools` doit rester strictement identique à l'existant.

---

## 3. Configuration : `environments.json`

### 3.1 Emplacement

- Chemin unique, absolu, hors de tout repo et hors de tout dossier synchronisé (Google Drive) :
  `/Users/<utilisateur>/.config/hometools/environments.json` (`<utilisateur>` : le compte macOS du serveur)
- Lu par le proxy (qui tourne en root : chemins absolus obligatoires) et par les scripts AppleScript.
- Validé contre `environments.schema.json` au chargement. Proxy : refuse de démarrer si le fichier est invalide. Scripts : abandon avec `ERR`.
- Le proxy recharge le fichier quand sa date de modification change ; aucun redémarrage n'est nécessaire pour ajouter un appareil.

### 3.2 Structure

```json
{
  "contractVersion": "1.0.0",
  "identities": {
    "<IP Tailscale>": { "env": "<envId>", "device": "<nom lisible>", "kind": "mac|ios", "isServer": false, "owner": "<propriétaire>" }
  },
  "environments": {
    "<envId>": {
      "label": "<nom affiché>",
      "enabled": true,
      "baseDir": "<chemin absolu>",
      "appParameters": "AppParameters.json",
      "mysql": { "schema": "<schéma>", "user": "<utilisateur>" },
      "s3": { "dataBucket": "<bucket>", "archivesBucket": "<bucket>", "prefix": "",
              "endpoint": "<URL https>", "awsProfile": "<profil AWS CLI>" },
      "events": {},
      "localArchive": { "root": "<chemin absolu>" },
      "capabilities": { "localArchive": false, "card24": false, "wineCellar": false, "mobileExpense": false, "receiptRead": false, "portfolio": false, "documents": false },
      "jobs": ["<nom de job>"]
    }
  }
}
```

### 3.3 Règles par champ

| Champ | Règle |
|---|---|
| `identities` | Clé = IP Tailscale IPv4. `env` doit exister dans `environments`. Exactement **un** appareil a `isServer: true`. |
| `identities.<IP>.owner` | Facultatif. Propriétaire de l'appareil (§1). Sert à proposer à un appareil ce qui appartient à son propriétaire (ex. les cartes nominatives de la saisie mobile, contrat du backend `docs/mobile-expense-contract.md`). Les propriétaires d'un environnement sont les valeurs de `owner` de ses appareils : il n'existe pas de liste séparée. Ce n'est pas un droit d'accès : tous les appareils d'un environnement lisent les mêmes données. |
| `enabled` | `false` : l'environnement est refusé partout (proxy et scripts), sans suppression de données. |
| `baseDir` | Racine des fichiers de l'environnement : `logs/`, `diagnostics/`, `AppParameters.json`, etc. Pour `hometools` : valeur actuelle, inchangée. |
| `appParameters` | Relatif à `baseDir`. Contenu métier inchangé par ce contrat. |
| `mysql` | Un schéma et un utilisateur dédiés par environnement (§8). `hometools` : schéma `Home`. Pas d'hôte dans le profil : la base est sur le serveur (`localhost`). |
| `s3.prefix` | Préfixe ajouté à toutes les clés. Vide si l'environnement possède ses buckets. |
| `s3.endpoint`, `s3.awsProfile` | Endpoint S3 (URL `https`) et profil AWS CLI utilisés par les scripts (§7). Facultatifs pour le schéma ; un script qui accède à S3 s'arrête en `ERR` s'ils manquent. Le proxy ne les lit pas : il a ses propres réglages (§7). |
| `events` | Objet vide : les emplacements des événements se déduisent du profil, `<baseDir>/events/` sur le Mac et `events/` dans le magasin `data` (`s3.dataBucket`, préfixe `s3.prefix`). `driveFolderId` est obsolète et ignoré ; sa suppression du schéma sera une évolution MAJOR. |
| `localArchive` | Requis si et seulement si `capabilities.localArchive` vaut `true`. Copie locale des archives sur le serveur ; la référence est le magasin `archives` (§6). `root` peut se trouver dans un dossier synchronisé (Google Drive, iCloud Drive, y compris un dossier partagé). |
| `jobs` | Liste des jobs Housekeeping exécutés pour cet environnement (§9.4). |

### 3.4 Capacités v1

| Capacité | Effet |
|---|---|
| `localArchive` | Autorise `/api/local/read` sur `localArchive.root` (copie locale du magasin `archives`, §6). `/api/local/open` exige en plus que l'appareil appelant soit le serveur (`isServer: true`). |
| `card24` | Autorise le job Card24 et les vues de suivi associées. |
| `wineCellar` | Active la cave à vins : page de la PWA, export `wine/cellar.json` par le housekeeping et événements `WIN` (contrat du backend `docs/wine-cellar-contract.md`). |
| `mobileExpense` | Active la saisie des dépenses depuis l'iPhone : exports `mobile/mobile.json` et `settings/bankingCards.json`, événements `MEX`, case « Mobile » des sous-catégories et cartes dans Master data (contrat du backend `docs/mobile-expense-contract.md`). |
| `receiptRead` | Autorise `POST /api/receipt/read` (lecture d'un ticket de caisse par l'API Claude, §5.3), depuis tout appareil de l'environnement. |
| `portfolio` | Active le domaine Portfolio (titres, positions, transactions et données de marché) : pages Portfolio et Indicators de la PWA, tuile Portfolio de l'iPhone. |
| `documents` | Active le domaine Documents (archives de documents) : page Documents de la PWA et tuile Documents de l'iPhone. Indépendante de `localArchive`, qui reste la copie locale des archives sur le serveur (§6) ; lire les documents dans le magasin `archives` ne demande pas cette capacité. |

Capacités de domaine (`wineCellar`, `portfolio`, `documents`) : elles disent si le domaine est montré par les clients ; le proxy ne refuse aucune route sans elles, les données restant limitées à l'environnement de l'appelant.

---

## 4. Résolution d'identité (proxy)

1. gunicorn écoute **uniquement** sur `127.0.0.1`. Toute requête arrive donc via `tailscale serve`.
2. Une requête sans en-tête `X-Forwarded-For` est refusée : `403 ENV_NO_PROVENANCE`.
3. L'IP retenue est la **première** valeur de `X-Forwarded-For`.
4. IP absente de `identities` : `403 ENV_UNKNOWN_DEVICE`.
5. Environnement `enabled: false` : `403 ENV_DISABLED`.
6. Chaque requête est journalisée avec `env`, `device`, méthode, chemin et statut. Aucune donnée métier ni secret n'est journalisé.
7. L'en-tête `X-Proxy-Key` reste exigé en défense complémentaire. Il n'identifie **pas** l'environnement.
8. Exceptions : `GET /health` (sonde technique, réponse `{ "ok": true }` sans aucune autre donnée) et les requêtes `OPTIONS` (preflights CORS du navigateur, sans données) ne sont soumis ni à la résolution d'identité ni à `X-Proxy-Key`. `GET /health` est aussi la sonde de l'outillage local (app myTooling, section « HomeTools › Proxy »), interrogé en direct et via `tailscale serve` : sa route, l'absence d'authentification et sa réponse `200 { "ok": true }` ne changent pas sans mettre myTooling à jour.

---

## 5. Contrat HTTP

### 5.1 En-têtes de réponse (toutes les réponses)

- `X-HomeTools-Contract: <version du contrat implémentée>`
- `X-HomeTools-Env: <envId>` (absent sur les erreurs 403 d'identité, sur les erreurs `503 CONFIG_INVALID` et sur les exceptions du §4.8)

### 5.2 `GET /api/whoami`

Premier appel de la PWA, avant toute autre requête.

```json
{
  "contractVersion": "1.0.0",
  "env": "hometools",
  "label": "HomeTools",
  "device": "iPhone Alex",
  "kind": "ios",
  "isServer": false,
  "owner": "alex",
  "capabilities": { "localArchive": true, "card24": true, "wineCellar": true, "mobileExpense": true, "receiptRead": true, "portfolio": true, "documents": true }
}
```

- `capabilities` contient **toutes** les capacités connues du contrat, avec leur valeur explicite.
- `owner` : propriétaire de l'appareil appelant (§3.3), `null` s'il n'est pas déclaré. Toujours présent.
- Ne renvoie jamais de chemins, buckets, schémas ou autres identifiants internes.

### 5.3 Endpoints existants

- Les chemins et formats actuels sont conservés. Leur sémantique devient « relative à l'environnement de l'appelant ».
- **S3** : le client fournit un magasin logique (`data` ou `archives`) et une clé relative. Il ne fournit jamais de nom de bucket. Le proxy calcule `bucket = s3.<store>Bucket` et `key = s3.prefix + cléRelative`. Les listings renvoient des clés relatives, préfixe retiré. Les clés dont un élément de chemin vaut `..` (ex. `../a`, `a/../b`), commençant par `/` ou contenant des caractères de contrôle sont rejetées (`400 INVALID_KEY`). Des points à l'intérieur d'un nom (ex. `see ....pdf`) sont acceptés.
  - Le magasin est transmis par le paramètre `store` : en query, ou dans le corps JSON pour `PUT /api/s3/write`. Une valeur autre que `data` ou `archives` est rejetée (`400 MISSING_PARAM`).
  - **Transition** : jusqu'à la fin de la phase P3, un `store` absent vaut `data`. Le rendre obligatoire ensuite sera une évolution MAJOR.
  - **Lecture** : `GET /api/s3/read` renvoie les octets bruts de l'objet, sans décodage, avec le `Content-Type` enregistré sur l'objet (`application/octet-stream` s'il est absent). Les deux magasins sont concernés : un objet texte est lu par le client avec son propre décodage (UTF-8), un PDF d'archives en binaire.
  - **Normalisation Unicode** : pour `GET /api/s3/read` et `GET /api/s3/head`, le proxy essaie la clé telle quelle, puis ses formes NFC et NFD. Il répond `404 NOT_FOUND` seulement si aucune n'existe. La clé renvoyée par `head` est celle qu'envoie le client. `write`, `delete` et `list` utilisent la clé exacte, sans essayer d'autre forme.
- **Local** : `/api/local/read` exige la capacité `localArchive` et reste confiné à `localArchive.root` ; ses clés suivent les mêmes règles que les clés S3 (`400 INVALID_KEY`). `/api/local/open` exige `localArchive` **et** `isServer`.
  - **Fichier non disponible** : un fichier absent de la copie locale, ou présent sans son contenu (dossier synchronisé dont le fichier n'est pas téléchargé sur le serveur), donne `404 NOT_FOUND` à `/api/local/read` et à `/api/local/open`. Le proxy ne déclenche aucun téléchargement.
- **Ticket de caisse** : `POST /api/receipt/read` exige la capacité `receiptRead`. Corps : l'image brute, `Content-Type: image/jpeg`, 3 Mo au plus (`413 PAYLOAD_TOO_LARGE` au-delà, `415 UNSUPPORTED_MEDIA` pour un autre type). Le proxy la fait lire par l'API Claude et répond `200 { "receipt": { "date", "time", "amount", "currency", "paymentMethod", "cardDigits", "merchant", "merchantBrand" } }` : `date` `AAAA-MM-JJ` ; `time` `HH:MM` (24 h) ; `amount` nombre positif arrondi au centime (total payé) ; `currency` code ISO 4217 ; `paymentMethod` `card`, `cash`, `twint` ou `other` ; `cardDigits` 4 chiffres ; `merchant` et `merchantBrand` texte. Tous les champs sont toujours présents ; un champ illisible ou hors format vaut `null`. Le client fait toujours confirmer le résultat.
  - Rien n'est conservé : ni l'image ni le résultat, ni sur disque ni dans le journal. La ligne de journal ajoute seulement la durée de l'appel et le nombre de jetons consommés.
- **Diagnostics et statuts** : servis depuis les emplacements de l'environnement de l'appelant uniquement. Le proxy n'a pas d'endpoint dédié : la PWA les lit dans le magasin `data` (`diagnostics/`, `events/status/`), donc dans les buckets de l'environnement de l'appelant.

### 5.4 Erreurs

Format unique :

```json
{ "error": { "code": "CAPABILITY_DENIED", "message": "texte lisible" } }
```

| Code | HTTP | Cas |
|---|---|---|
| `ENV_NO_PROVENANCE` | 403 | Pas de `X-Forwarded-For` |
| `ENV_UNKNOWN_DEVICE` | 403 | IP non déclarée |
| `ENV_DISABLED` | 403 | Environnement désactivé |
| `CAPABILITY_DENIED` | 403 | Capacité absente ou appareil non serveur |
| `INVALID_KEY` | 400 | Clé S3 ou chemin invalide |
| `AUTH_INVALID` | 401 | `X-Proxy-Key` absente ou fausse |
| `CONFIG_INVALID` | 503 | `environments.json` invalide après rechargement |
| `NOT_FOUND` | 404 | Objet S3, fichier local ou route absents |
| `MISSING_PARAM` | 400 | Paramètre obligatoire absent ou valeur non reconnue (ex. `store`) |
| `STORAGE_ERROR` | 500 | Échec S3, disque ou ouverture native |
| `PAYLOAD_TOO_LARGE` | 413 | Corps trop volumineux |
| `UNSUPPORTED_MEDIA` | 415 | Type de contenu refusé |
| `UPSTREAM_ERROR` | 502 | API Claude en erreur, refus ou délai dépassé |
| `RECEIPT_UNAVAILABLE` | 503 | Lecture des tickets non configurée (clé API absente) |

Un 502 ou un 503 **sans** corps au format du contrat vient de la passerelle (proxy injoignable).

**Compatibilité** : la PWA compare le MAJOR de `contractVersion` (via `/api/whoami`) avec le sien. S'ils diffèrent, elle affiche un écran bloquant explicite et n'effectue aucune autre requête.

---

## 6. Stockage S3

- Les deux buckets existants avant le contrat (données et archives) restent ceux de `hometools`, sans préfixe et sans migration de données.
- Chaque nouvel environnement reçoit ses propres buckets (ex. `<envId>-data`, `<envId>-archives`), sous réserve de disponibilité des noms chez Hetzner.
- **Référence des archives** : le magasin `archives` (`s3.archivesBucket`, préfixe `s3.prefix`) est la référence des documents archivés de chaque environnement. `localArchive.root`, quand il existe, en est une copie locale sur le serveur. Elle sert à la lecture rapide (`/api/local/read`) et à l'ouverture native (`/api/local/open`). Un environnement sans `localArchive` (ex. `fantoine`) n'a que le magasin `archives`.
  - **Écritures** : tout ajout, déplacement (classement) ou suppression d'un document se fait d'abord dans le magasin `archives`, puis dans la copie locale par le même traitement. Un échec dans le magasin annule l'opération ; un échec sur la copie locale n'est qu'un avertissement, rattrapé par la copie de nuit.
  - **Noms** : les clés du magasin sont en Unicode NFC. Les anciennes clés décomposées (NFD) de `hometools` ont été renommées en NFC le 2026-11-19. La réconciliation signale toute clé qui ne serait pas en NFC. Le proxy essaie toujours les deux formes (§5.3).
  - **Suppression** : un document supprimé est déplacé dans la corbeille du magasin, `_deleted/<AAAA-MM-JJ>/<clé>` (date de la suppression), et retiré de la copie locale. La corbeille n'est ni indexée, ni réconciliée, ni copiée sur le disque ; les scripts la purgent après 90 jours.
  - **Copie locale** : une étape de nuit ajoute à `localArchive.root` les documents du magasin qui y manquent. Elle ne supprime, ne remplace et ne déplace jamais un fichier local, compare les noms en NFC sans lire le contenu des fichiers, et signale sans y toucher les fichiers présents seulement en local. Une seule exception à « rien n'est copié d'une copie locale vers le magasin » : au classement d'un document (`ARCHIVE_UPDATED`), une copie locale dont la taille diffère de celle du magasin a été modifiée sur le serveur (annotation, nouvel enregistrement) ; elle est envoyée dans le magasin sous la même clé avant le déplacement, l'ancienne version étant copiée dans la corbeille `_deleted/<AAAA-MM-JJ>/<clé>`. Un échec n'est qu'un avertissement : le classement se fait avec la version du magasin. Une copie locale modifiée après le classement est renvoyée par l'étape de nuit de la copie locale, aux mêmes conditions (taille différente, ancienne version dans la corbeille) et seulement si elle est plus récente que l'objet du magasin, non vide, téléchargée (iCloud Drive) et inchangée depuis 10 minutes ; sinon elle est seulement signalée. Une modification qui garde exactement la même taille n'est pas détectée.
  - **Réconciliation** : l'index MySQL des archives est comparé au magasin `archives`, pour tout environnement, avec ou sans `localArchive`.
  - **Transition** : terminée le 2026-11-09 (1.5.1). `hometools` suit les règles ci-dessus ; la publication disque → magasin n'existe plus.

---

## 7. Secrets

- **Proxy** : fichier de secrets `proxy.env`, hors de tout repo. Les secrets propres à un environnement suivent la forme `NOM__<ENVID_MAJUSCULES>` (ex. `S3_SECRET__FANTOINE`) ; les secrets communs gardent leur nom actuel.
- **Scripts AppleScript** : Trousseau macOS, service `hometools-<usage>-<envId>` (ex. `hometools-mysql-fantoine`), lu via `security find-generic-password -s <service> -w`. Un identifiant associé au secret (ex. Card24) est porté par l'attribut compte de l'élément.
- **Accès S3 des scripts** : profil AWS CLI nommé par `s3.awsProfile`, dans `~/.aws/credentials` de l'utilisateur du serveur (hors de tout repo) ; pas de clé S3 dans le Trousseau.
- **API Claude (proxy)** : `ANTHROPIC_API_KEY` dans `proxy.env`, commune à tous les environnements (un seul compte). Facultative : absente, `POST /api/receipt/read` répond `503 RECEIPT_UNAVAILABLE` et le reste du proxy fonctionne. Elle ne quitte jamais le proxy.
- Aucun secret dans les logs, les diagnostics, les réponses HTTP ou le stockage navigateur en clair.

---

## 8. MySQL

- Un schéma par environnement : `hometools` → `Home` (existant) ; `fantoine` → `Fantoine` (créé à partir de la structure de `Home`, sans données).
- Utilisateur MySQL : déclaré par `mysql.user` du profil. Cible : un utilisateur dédié par environnement, avec des droits limités à **son** schéma, et son mot de passe dans le Trousseau (§7, `hometools-mysql-<envId>`). **Transition** : `root` (connexion locale, sans mot de passe) reste admis pour un environnement tant que son utilisateur dédié n'est pas créé. L'isolation de la base (I3) repose alors sur `mysql.schema` du profil et sur l'absence de schéma en dur (I4), et non sur les droits MySQL. Le passage à l'utilisateur dédié ne demande aucun changement de code : il suffit de changer `mysql.user` et de créer l'élément du Trousseau.
- Aucune requête n'utilise de nom de schéma en dur : le schéma vient de `mysql.schema`.

---

## 9. Scripts backend (AppleScript)

### 9.1 Interface d'appel

- **Script d'entrée** (lancé par un LaunchAgent, à la main ou par un outil extérieur) : `envId` en premier argument (`on run argv`).
- **Script enfant** (lancé par un autre script) : premier argument = configuration d'exécution JSON, construite une seule fois par le script d'entrée à partir du profil (via `HomeToolsEnv`). Elle contient un objet `env` dont `env.id` vaut l'`envId` ; toutes les valeurs d'environnement en proviennent.
- `envId` absent ou inconnu, environnement désactivé, ou configuration sans `env.id` : `logLine("ERR ", ...)` puis arrêt.

### 9.2 Bibliothèque partagée `HomeToolsEnv`

Script bibliothèque unique, chargé par `load script`. Handlers minimaux :

| Handler | Rôle |
|---|---|
| `loadEnv(envId)` | Lit et valide `environments.json`, renvoie le profil sous forme de record. |
| `envPath(envId, key)` | Chemin absolu dérivé de `baseDir` (`logs`, `diagnostics`, `appParameters`, …). |
| `hasCapability(envId, name)` | Booléen ; `false` si la capacité est absente. |
| `envSecret(envId, usage)` | Lecture Trousseau (§7). |
| `envSecretAccount(envId, usage)` | Attribut compte du même élément du Trousseau (§7). |

### 9.3 Fichiers par environnement

- Logs : `<baseDir>/logs/YYYY-MM-DD Housekeeping.log`. Format des lignes inchangé : l'environnement est donné par l'emplacement du fichier, sans préfixe dans les lignes.
- Diagnostics : `<baseDir>/diagnostics/homeMessages.json`. Mêmes règles qu'aujourd'hui (écriture atomique `jq` + `mktemp`/`mv`, ordre du plus récent au plus ancien).
- Événements et statuts : emplacements définis par `events` (§3.3).

### 9.4 Orchestration

- Housekeeping itère sur les environnements `enabled` et, pour chacun, n'exécute que les jobs listés dans `jobs`. Les interrupteurs de nuit d'`AppParameters.json` (`housekeeping.<job>`) filtrent à l'intérieur de cette liste : un job absent de `jobs` n'est jamais exécuté, un job présent peut être désactivé la nuit.
- Surveillances de dossiers (LaunchAgents à `WatchPaths`) : un LaunchAgent par environnement, qui passe son `envId` au script d'entrée.
- L'échec d'un environnement est journalisé et n'empêche pas le traitement des autres.

---

## 10. Frontend (PWA et WebApp)

- **Un seul protocole.** PWA et WebApp passent toutes deux par l'URL `ts.net` et le proxy, y compris la WebApp sur le serveur. Aucun accès direct à `localhost`.
- **Démarrage.** `/api/whoami` est appelé en premier. En cas d'erreur, un écran bloquant affiche le code et le message (§5.4).
- **Store d'environnement.** Il contient `env`, `label`, `device`, `kind`, `isServer`, `owner` et `capabilities`. Le libellé de l'environnement est visible en permanence dans l'interface.
- **Aucune notion d'environnement dans les requêtes** (I1). Les URLs, clés et noms de fichiers restent relatifs.
- **Stockage navigateur.** Toutes les clés localStorage et IndexedDB sont préfixées `ht:<envId>:`. Migration unique des clés existantes vers `ht:hometools:` au premier démarrage sous contrat 1.x.
- **Coffre de secrets.** Un coffre par environnement (clé de stockage préfixée) ; chiffrement inchangé.
- **Fonctionnalités.** Vues et actions conditionnées par `capabilities` ; une capacité absente masque la fonctionnalité.
- **Archives sur le serveur.** Quand la copie locale répond `404 NOT_FOUND` (§5.3), la PWA lit le document dans le magasin `archives` (`/api/s3/read`).

---

## 11. Phases de migration

| Phase | Contenu | Critère de sortie |
|---|---|---|
| **P0** | Contrat publié dans les 3 repos ; `environments.json` créé avec `hometools` seul | Fichier valide contre le schéma |
| **P1** | Proxy conforme (§4, §5, §6) | `hometools` strictement inchangé ; appareil inconnu refusé (403) |
| **P2** | Scripts conformes (§9) | Nuit Housekeeping identique à l'existant |
| **P3** | PWA/WebApp conformes (§10) | Mac et iPad de `hometools` identiques à l'existant ; libellé affiché |
| **P4** | Création de `fantoine` : buckets, schéma, utilisateur MySQL, dossiers, appareils déclarés | Isolation vérifiée dans les deux sens |

Chaque phase est testée et validée avant d'entamer la suivante.

---

## 12. Journal des versions

| Version | Date | Changement |
|---|---|---|
| 1.0.0 | 2026-10-30 | Version initiale |
| 1.0.1 | 2026-11-02 | §0 : emplacement des copies et fichiers compagnons ; §7 : nom du fichier de secrets du proxy |
| 1.0.2 | 2026-11-02 | §3.1 : `environments.json` déplacé hors de Google Drive. Rectificatif publié en PATCH : le chemin n'avait encore aucun utilisateur |
| 1.1.0 | 2026-11-02 | §4.8 : exceptions `/health` et `OPTIONS` ; §5.1 : cas sans `X-HomeTools-Env` ; §5.3 : paramètre `store` (absent = `data` jusqu'à la fin de P3), diagnostics et statuts lus dans le magasin `data` ; §5.4 : codes `NOT_FOUND`, `MISSING_PARAM`, `STORAGE_ERROR` |
| 1.1.1 | 2026-11-05 | §9.3 : pas de préfixe d'environnement dans les lignes de journal (le fichier est propre à l'environnement). Rectificatif publié en PATCH : l'exigence n'avait encore aucune implémentation |
| 1.2.0 | 2026-11-05 | I4 : exception pour l'emplacement du code ; I7 et §9.1 : `envId` pour les scripts d'entrée, configuration d'exécution portant `env.id` pour les scripts enfants ; §3.2 et §3.3 : `s3.endpoint` et `s3.awsProfile` (facultatifs), hôte MySQL `localhost`, `events` vide et `driveFolderId` obsolète ; §7 : identifiant dans l'attribut compte, accès S3 des scripts par profil AWS CLI ; §9.2 : `envSecretAccount` ; §9.4 : interrupteurs de nuit et un LaunchAgent par environnement |
| 1.2.1 | 2026-11-08 | §5.3 : `INVALID_KEY` ne vise que `..` comme élément de chemin (un nom d'archive existant contient `....`), et s'applique aussi aux clés de `/api/local/*`. Rectificatif publié en PATCH : seul le proxy applique cette règle, depuis la phase P1 en cours, et aucun client ne dépend du refus |
| 1.2.2 | 2026-11-08 | §4.8 : `GET /health` est aussi la sonde de myTooling (pilotage du proxy) ; sa forme est figée. Clarification publiée en PATCH : aucun changement de comportement |
| 1.3.0 | 2026-11-08 | §5.3 : `GET /api/s3/read` renvoie les octets bruts de l'objet avec son `Content-Type` (lecture des PDF d'archives par S3 hors du Mac) ; `read` et `head` essaient la clé telle quelle, puis en NFC et NFD. Évolution MINOR : le contenu des lectures qui réussissaient est inchangé, seul l'en-tête `Content-Type` change, et la PWA ne le lit pas |
| 1.3.1 | 2026-11-08 | §8 : `root` admis comme utilisateur MySQL d'un environnement pendant une transition ; l'utilisateur dédié reste la cible. Rectificatif publié en PATCH : aucun code ne change, les scripts acceptent déjà les deux (`passwordService` vide pour `root`) |
| 1.4.0 | 2026-11-09 | §6, §3.3, §3.4 : le magasin `archives` est la référence des archives de chaque environnement, `localArchive.root` en est une copie locale facultative ; transition pour `hometools`, dont le disque reste la source. Évolution MINOR : nouvelle règle, sans changement de code pour le proxy et la PWA, et `hometools` inchangé |
| 1.5.0 | 2026-11-09 | §6 : règles du magasin `archives` de référence (écritures dans le magasin d'abord, clés NFC, corbeille `_deleted/` purgée après 90 jours, copie locale sans suppression, réconciliation sur le magasin), transition précisée ; §3.3 : `localArchive.root` dans un dossier synchronisé ; §5.3 : `404 NOT_FOUND` pour un fichier local absent ou non téléchargé ; §10 : repli de la PWA sur le magasin. Évolution MINOR : `hometools` inchangé jusqu'à la bascule, les lectures locales qui réussissent aujourd'hui sont inchangées |
| 1.5.1 | 2026-11-09 | §6 : fin de la transition, `hometools` écrit aussi d'abord dans le magasin `archives` et sa copie locale en est alimentée ; la publication disque → magasin est retirée. Publié en PATCH : bascule annoncée en 1.5.0, sans changement d'interface |
| 1.6.0 | 2026-11-14 | §3.4 : capacité `wineCellar` (cave à vins), `false` par défaut ; schéma et exemples complétés. Évolution MINOR : nouvelle capacité avec défaut `false`, aucun comportement existant ne change |
| 1.6.1 | 2026-11-19 | §6 : toutes les clés du magasin sont en NFC (anciennes clés NFD de `hometools` renommées le 2026-11-19), signalées par la réconciliation sinon. Publié en PATCH : aucun changement d'interface, le proxy essaie toujours les deux formes |
| 1.7.0 | 2026-11-25 | §3.4 : capacité `mobileExpense` (saisie des dépenses depuis l'iPhone), `false` par défaut ; schéma et exemples complétés. Évolution MINOR : nouvelle capacité avec défaut `false`, aucun comportement existant ne change |
| 1.8.0 | 2026-11-25 | §1, §3.2, §3.3 : `owner` facultatif pour chaque appareil de `identities` (propriétaire, identifiant stable) ; §5.2 et §10 : `owner` renvoyé par `/api/whoami` (`null` s'il est absent) et gardé dans le store d'environnement ; schéma et exemples complétés. Évolution MINOR : nouveau champ facultatif, aucun comportement existant ne change |
| 1.8.1 | 2026-11-27 | §6 : au classement, une copie locale modifiée sur le serveur (taille différente) est envoyée dans le magasin, l'ancienne version dans la corbeille. Publié en PATCH : aucun changement d'interface pour le proxy et la PWA |
| 1.8.2 | 2026-11-28 | §6 : l'étape de nuit de la copie locale renvoie aussi dans le magasin une copie locale modifiée après le classement (taille différente, plus récente que l'objet), l'ancienne version dans la corbeille. Publié en PATCH : aucun changement d'interface pour le proxy et la PWA |
| 1.9.0 | 2026-11-28 | §3.4 : capacité `receiptRead`, `false` par défaut ; §5.3 : `POST /api/receipt/read` (ticket de caisse lu par l'API Claude, rien n'est conservé) ; §5.4 : codes `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA`, `UPSTREAM_ERROR`, `RECEIPT_UNAVAILABLE` ; §7 : `ANTHROPIC_API_KEY` facultative ; schéma et exemple complétés. Évolution MINOR : nouvel endpoint, nouvelle capacité à `false` par défaut, nouveaux codes ; aucun comportement existant ne change |
| 1.10.0 | 2026-12-04 | §3.4 : capacités `portfolio` (pages Portfolio et Indicators, tuile Portfolio) et `documents`, `false` par défaut, et règle des capacités de domaine (aucun refus côté proxy) ; §3.2 et §5.2 : exemples complétés (y compris `receiptRead`, omis en 1.9.0) ; schéma et exemple complétés. Évolution MINOR : nouvelles capacités avec défaut `false`, aucun comportement existant ne change |
| 1.10.1 | 2026-12-04 | §1, §3.1, §6, §11 et exemple : noms réels (appareils, chemins, buckets, personne) remplacés par des valeurs fictives ou génériques, le contrat étant recopié dans des repos publics. Rectificatif publié en PATCH : aucune règle ni interface ne change |
