# iHomeTools — web app iPhone (front-end)

Application personnelle, **iPhone uniquement**, compagnon de HomeTools : saisie des dépenses par carte au moment du
paiement (carte ou TWINT) et réel face au budget pour les sous-catégories choisies.
Développeur unique : Michel.

Repos liés : HomeTools (PWA Mac / iPad) dans `../HomeTools`, backend AppleScript et Python dans `../Backend`, proxy Flask
dans `../hometools-proxy`. Chacun a son propre CLAUDE.md.

## Contrats

- Contrat métier : `../Backend/docs/mobile-expense-contract.md` (saisies, événements `PWA-MEX_…`, export
  `mobile/mobile.json`, réel et budget, liaison au mouvement). Lecteur : `src/features/expenses/contracts/mobile.ts`.
- Contrat multi-environnements : `contracts/MULTI_ENV_CONTRACT.md` (copie ; la canonique est dans
  `../hometools-proxy/contracts/`). Ne jamais la modifier ici sans la modifier d'abord là-bas.
- Capacité requise : `mobileExpense`. Sans elle, l'app l'indique et ne lit rien. Capacité `receiptRead` (contrat
  1.9.0) : bouton « Scan receipt » d'Add, masqué sans elle.

## Stack

- Vue 3 + TypeScript + Vite, sans routeur. Alias `@/` → `src/`, base `/iHomeTools/` en production.
- Web app de l'écran d'accueil iOS (manifest + balises meta) ; **pas de service worker**.
- Déployée sur GitHub Pages : `https://mikel-kel.github.io/iHomeTools/`, même origine que HomeTools (le proxy
  l'accepte déjà en CORS). Coffre de la clé propre à l'app (`ihometools-vault`).
- **Le repo est public** → aucun secret, aucune donnée réelle (cartes, porteurs, montants) dans le code ni les exemples.
  - `.env.local` (ignoré) : `VITE_PROXY_URL`. Toute variable `VITE_*` finit en clair dans le bundle public.
  - La clé du proxy n'est jamais dans le build : saisie une fois sur l'iPhone, rangée chiffrée (`proxyKeyVault.ts`).
- Commandes : `npm run dev` (http://localhost:5173), `npm run build` (`vue-tsc -b && vite build`). Pas de tests ni de lint.
  `noUnusedLocals` / `noUnusedParameters` : tout code inutilisé fait échouer le build.
- Après chaque modification du code : vérifier que le build passe (type-check inclus) avant de rendre la main.

## Architecture

- Code en modules (choix de Michel, 2026-12-04) : `src/core/` (proxy, environnement, version, maintenance, stockage,
  utilitaires, composants communs), un dossier par domaine dans `src/features/` (`expenses/`, `portfolio/`,
  `documents/`, `wineCellar/`). Le cœur n'importe jamais un module : un module s'y abonne au démarrage
  (`features/expenses/expenses.ts` : `onAppParameters`, `holdReloadWhile` de `versionGuard.ts`). Module Expenses :
  `ExpensesModule.vue` (onglets), `components/`, `contracts/`, `services/`, `views/`.
- Accueil (`src/shell/`) : registre des modules (`modules.ts` : libellé, icône, capacité, écran chargé à la demande,
  « Refresh » éventuel ; modules autorisés gardés pour l'usage hors ligne, `ht:<envId>:modules`, Expenses seul par
  défaut), réglage de l'iPhone (`homeSettings.ts`, `ht:<envId>:home` : ordre et tuiles masquées, au moins une
  montrée), `HomeScreen.vue` (tuiles, « Edit » : case et ↑ ↓). Plus d'un module autorisé : l'app s'ouvre toujours
  sur l'accueil (choix de Michel), titre de l'en-tête = module, l'icône de l'en-tête ramène à l'accueil, module gardé
  ouvert en mémoire (`KeepAlive`). Un seul : ni accueil ni retour. Aucun : message.
- Réseau : uniquement le proxy, via Tailscale (`proxyFetch`, `src/core/services/proxy/proxyClient.ts`, seul module qui lit
  `VITE_PROXY_URL` et envoie `X-Proxy-Key`). L'iPhone doit être déclaré dans `identities` de `environments.json` du proxy.
- Démarrage : `GET /api/whoami` d'abord (`src/core/services/environment/`), relance toutes les minutes et au retour au
  premier plan. Écran bloquant `AppUnavailable.vue` en cas de refus, de clé absente ou refusée, de contrat incompatible.
- **Hors ligne** (choix de Michel) : proxy injoignable avec une clé déjà rangée → l'app s'ouvre quand même
  (`appUsable`), sous l'environnement du coffre (`storedEnvId`), avec les dernières données gardées ; bandeau d'état
  dans `App.vue`.
- Version (mêmes règles que HomeTools, `src/core/services/version/versionGuard.ts`) : `__APP_VERSION__` comparée à
  `iHomeToolsVersion` de `settings/AppParameters.json` (écrite par myTooling à chaque Deliver ; avec `followUp.warningPercent`, seules clés lues) ;
  contrôle à la connexion, au retour au premier plan et toutes les 5 min (au plus une fois par minute ; HomeTools : 30 et
  5 min, différence voulue par Michel). App plus ancienne :
  bandeau « Reload » (attend la fin d'un envoi, recharge avec `?v=<version>`) / « Later » (30 min). Référence absente
  ou illisible : rien.
- Maintenance (`settings/appStatus.json`, contrat `../Backend/docs/app-status-contract.md`,
  `src/core/services/appStatus/appStatusGuard.ts`) : **pas de blocage** (choix de Michel), bandeau avec le message ; la file
  ne part pas pendant la maintenance, envoi dès sa fin. Contrôle toutes les 5 min, toutes les minutes pendant une
  maintenance.
- Stockage de l'iPhone : `browserStorage.ts`, localStorage préfixé `ht:<envId>:` (`mobile`, `currencies`, `mex.queue`,
  `mex.lastCard`, `owner`, `subCategoryLabels`, `parties`, `budget.period`, `mobile.details`, `modules`, `home`, `portfolio`, `markets`, `documents.tags`, `documents.various`, `documents.tourism`, `documents.folders`) ; IndexedDB (`largeStorage.ts`, même préfixe) :
  `documents`, `wine`, `wine.photo:<clé>`.
- Données : lecture et écriture par `/api/s3/read` et `/api/s3/write` (`store=data`, `src/core/services/storage/dataStore.ts`) ;
  jamais d'accès S3 direct. `mobile/mobile.json` et les devises de `settings/exchangeRates.json` : `src/features/expenses/services/mobileData.ts`
  (partagés par les onglets, rechargés à la connexion, au retour au premier plan et sur « Refresh » ; `mobile.json` seul,
  sans « Loading… », toutes les 15 secondes tant que l'app est à l'écran et après le succès d'une saisie envoyée).
  Parties de `settings/parties.json` (environ 440 Ko) : service commun aux modules
  (`src/core/services/parties/partiesData.ts`, lecteur `src/core/contracts/parties.ts`, toutes les parties, copie réduite
  gardée) ; relues par Expenses à la connexion, sur « Refresh » et après un refus du Mac (commerçant, contrat mobile
  v0.9 : sans parties réservées ni dossiers d'archives), par Documents sur « Refresh » ou si pas encore lues.
- Événements vers le Mac, communs aux modules : `src/core/services/storage/eventFiles.ts` (nom
  `PWA-<trigramme>_<AAAAMMJJHHMMSS>_<suffixe>.json`, demande de rapatriement `STORAGE_PULL_REQUESTED` version 2,
  `source: "iphone"`, statut dans `events/status/`).
- Saisies : `src/features/expenses/services/expenseQueue.ts`. Création, modification et annulation rangées d'abord sur l'iPhone
  (un élément par saisie, action `save` ou `cancel`, `clientUpdatedAt` toujours plus récent), puis envoyées dès que le
  proxy répond : `events/PWA-MEX_<AAAAMMJJHHMMSS>_<id>[_DEL].json` (`MOBILE_EXPENSE_SAVED` ou `MOBILE_EXPENSE_CANCELLED`,
  nom fixé au premier essai ; nouveau fichier pour une version déjà partie) puis `events/control/<eventId>.json`
  (`STORAGE_PULL_REQUESTED` version 2, `source: "iphone"`). Rien ne change pendant l'étape `written`. Un élément quitte la
  file quand `mobile.json` publie la saisie (clientUpdatedAt au moins aussi récent), ou sur le succès d'une annulation ;
  une saisie jamais partie et annulée est seulement retirée. Refus lu dans `events/status/<nom>`, affiché tel quel,
  « Discard » dans History.
- Expenses (`HistoryView.vue`) : intertitres Today, Yesterday, Last week (2 à 7 jours, jour sur la ligne), puis un par
  jour (« Mon 17.11 ») ; sinon heure seule sur la ligne. Aucun filtre (choix de Michel).
- Détail d'une sous-catégorie (`DetailSheet.vue`) : intertitres par jour en Month (mêmes règles), par mois de
  référence en Year to date et Year (« November », jour sur la ligne) ; règles communes dans `src/core/utils/dayGroups.ts`.
  Pastilles All et « Unconfirmed · n » (nombre de lignes), seulement s'il y a des lignes non confirmées, jamais gardé.
  Pas de filtre par carte : `details.json` ne publie pas la carte (contrat mobile à faire évoluer si besoin).
- Formulaire commun `ExpenseForm.vue` (Add et modification ; `scope` : `all`, `classification`, `none`). History ouvre
  `ExpenseSheet.vue` : saisie ouverte ou refusée, tout modifiable et annulable (deux touchers) ; liée, sous-catégorie,
  commerçant et commentaire seulement, annulable (le Mac défait la liaison) ; allouée, annulée, en cours d'envoi ou d'annulation :
  lecture seule. Date du paiement choisie
  dans Add (aujourd'hui par défaut, 60 jours en arrière au plus, heure de l'enregistrement) et modifiable tant que la
  saisie est ouverte ou refusée (même heure) ; l'heure n'est jamais choisie (choix de Michel).
- Ticket de caisse (contrat multi-environnements 1.9.0, § 5.3, `src/features/expenses/contracts/receipt.ts`,
  `src/features/expenses/services/receiptReader.ts`) : « Scan receipt » d'Add (proxy joignable et `receiptRead`), photo prise ou
  choisie, réduite à 1500 px en JPEG, envoyée à `POST /api/receipt/read` (le proxy appelle Haiku 5.5, rien n'est
  gardé). `ExpenseForm.prefill` reprend la carte (payé par TWINT : l'entrée TWINT du propriétaire ; sinon la seule du
  propriétaire dont `cardDigits`, contrat mobile v0.13, est celui du ticket ; aucune ou plusieurs : carte gardée,
  signalé), montant, devise proposée, date dans les limites et commerçant (partie
  retrouvée par `merchantBrand`, sinon par le texte du ticket, mots entiers ; sinon texte libre) ;
  sous-catégorie (sauf si elle ne va plus avec la carte) et commentaire inchangés. Note « check before saving » avec ce qui n'est pas repris, cash
  signalé ; Michel confirme toujours.
- TWINT (contrat mobile v0.15) : carte de débit avec `twint: true` (cochée dans Master data, au plus une par compte et
  par propriétaire) → Add propose une entrée « TWINT » juste après elle (même couleur, devise et suivi) ; la saisie
  garde le `cardId` de la carte avec `twint: true` (absent = `false`, file d'attente comprise) ; le Mac la lie à un
  débit TWINT du compte. Libellé « TWINT », « TWINT · <carte> » si le propriétaire en a plusieurs (`paymentLabel`,
  `mobileData.ts`) ; dernier moyen retenu `mex.lastCard` = `{ cardId, twint }` (ancien numéro seul accepté).
- Module Portfolio (`src/features/portfolio/`, capacité `portfolio`, **lecture seule**, aucun événement `PFL`) :
  `portfolio/portfolio.json` tel quel (contrat `../Backend/docs/portfolio-contract.md` 1.2, lecteur
  `contracts/portfolio.ts`), lu seulement avec la capacité, à la connexion, au retour au premier plan et sur
  « Refresh » ; copie gardée hors ligne. Écran unique `PortfolioModule.vue` : répartition en premier
  (`PortfolioPie.vue`, anneau comme HomeTools : liquidités puis une tranche par position, poids publiés, sans
  regroupement « Other », toucher = part et valeur au centre ; couleurs `--chart-series-*` de HomeTools), résumé (`totals`), avertissements,
  positions sous un intertitre par type (`sortOrder` puis libellé, sous-total `securityTypes[].totals` du Mac s'il
  existe, titres sans type connu sous « Other »), liquidités, positions soldées ; `PositionSheet.vue` (détail, part par
  dépositaire). Pastilles Portfolio / Markets en tête (choix jamais gardé) : Markets montre les sections Markets,
  FX Rates et Securities de l'accueil de HomeTools (`settings/homeSummary.json`, lecteur `contracts/homeSummary.ts` repris de
  HomeTools, taux `tag: "S"` seulement ; titres dans l'ordre du fichier, déjà filtrés par le Mac sur `securities.list`
  d'`AppParameters.json`, description et devise sous le code, toucher un titre détenu ouvre sa position ; `services/marketSummary.ts`, `components/MarketsPanel.vue`),
  lu avec la capacité aux mêmes moments que le portefeuille, copie gardée (`markets`). Avertissements : « See warnings on iPad or Mac. » seulement (choix de Michel). Montré en entier sur chaque iPhone (portefeuille du ménage). Cours ou change « late » : date plus de
  7 jours avant le jour de publication (seuil de l'iPhone, le Mac n'en a pas). Aucun total calculé par l'iPhone.
- Module Documents (`src/features/documents/`, capacité `documents`, **lecture seule**, aucun événement `TOC`) :
  **source unique avec HomeTools** (choix de Michel) : `archive/index.json` et `archive/<année>.json` (contrat
  `../Backend/docs/documents-contract.md` 2.1, lecteur `contracts/archive.ts` repris de HomeTools, sans « A Classer », avec
  `size`, `physicalName` ramené en NFC), tags de `settings/documentTags.json` (`contracts/documentTags.ts`, repris de
  HomeTools), parties par le service commun. Lus seulement quand le module est à l'écran (première ouverture, puis
  au plus toutes les 30 min, retour au premier plan, reconnexion) : `index.json`, puis chaque année dont la date
  (`yearsUpdatedAt`, contrat 2.1) diffère de la copie et toute année pas encore gardée (index plus ancien :
  `foldersUpdated`, toutes s'il est vide) ; « Refresh » relit tout (environ 2,6 Mo). Copie dans IndexedDB
  (`src/core/services/environment/largeStorage.ts`, clé `ht:<envId>:documents` : index et années tels que publiés). `DocumentsModule.vue` : un champ de
  recherche (tous les mots, sans casse ni accents : partie, textes, dossier, date, montant) et filtres (choix de Michel, jamais
  gardés) : pastilles des dossiers de base (`archiveFolders` d'`AppParameters.json`, comme HomeTools, sans « A Classer »,
  reçus avec la version : `services/archiveFolders.ts`, `ht:<envId>:documents.folders`) et tags en petits carrés de leur
  couleur seuls (libellé montré 1,5 s au toucher), avec les règles de HomeTools (`useArchiveFilters.ts`) : plusieurs
  tags (au moins un), dossier Bills choisi → tags remis à zéro et, sans tag choisi, documents du tag 7 cachés (contrat documents 2.1, § 5.3). Sur une
  ligne avec flèches ‹ › (`components/ChipStrip.vue`, « All » en premier) : dates de paiement de Bills (`dtaDate`, la plus récente d'abord, la
  prochaine à venir choisie d'avance, sinon la dernière) et sous-dossiers de Various et Tourism
  (`settings/variousFolders.json`, `tourismFolders.json`, lecteur `contracts/archiveSubFolders.ts` repris de HomeTools,
  copies `documents.various`, `documents.tourism`) ; remis à zéro au changement de dossier. Pas de filtre d'année. Tri par date puis `tocid` décroissants, au plus 100 lignes ; aucune partie pour
  -1 (N/A) et 0 (To assign). `DocumentViewer.vue` : fichier lu par `/api/s3/read` (`store=archives`, `documentFile.ts`), jamais
  gardé, montré dans l'app en plein écran (PDF : toutes les pages dessinées par pdf.js, `pdfjs-dist` build legacy, 6.2.108 au moins pour la faille
  GHSA-hq66-cqwq-w95j, chargé à la demande, `components/PdfPages.vue`, pages proches de l'écran seules dessinées, zoom + / − de
  100 à 300 % ; Safari n'affiche que la première page d'un PDF dans un cadre ; image), « Share » (feuille de partage d'iOS) ou
  « Download » ; confirmation au-delà de 20 Mo. On ne quitte jamais l'app (pas de bouton retour en web app).
- Module Wine cellar (`src/features/wineCellar/`, capacité `wineCellar`, `true` pour Home seulement ; périmètre choisi
  par Michel le 2026-12-13 : lecture, puis gestes du cellier, en ligne seulement) : `wine/cellar.json` version 2 (contrat
  `../Backend/docs/wine-cellar-contract.md`, lecteur `contracts/wineCellar.ts` repris de HomeTools), lu quand le module est
  à l'écran (ouverture, retour au premier plan, reconnexion) et sur « Refresh », copie dans IndexedDB (`wine`).
  Photos des étiquettes gardées sur l'iPhone (choix de Michel, environ 9 Mo) : `services/winePhotos.ts`, une entrée
  IndexedDB par clé (`wine.photo:<clé>`, une photo ne change jamais de contenu sous la même clé), manquantes lues en
  arrière-plan après chaque lecture de la cave, anciennes retirées ; lecture binaire `readDataBlob` (`dataStore.ts`).
  `WineCellarModule.vue` (règles de `WineCellarView.vue` de HomeTools, réduites, jamais gardées) : recherche (nom,
  producteur, région, pays, millésime), In stock / History / All, Favorites, couleurs, tri Name / Vintage / Drink
  before ; nombre de vins et de bouteilles de la sélection (comme HomeTools) ; « drink before » passé signalé ;
  vignette chargée à l'approche de l'écran (`WinePhoto.vue`). `WineSheet.vue` : fiche en lecture (champs de la fiche
  de HomeTools, photo, commentaires, dégustations) et gestes du cellier (`services/wineEvents.ts`, contrat § 3,
  **en ligne seulement**, pas de file : hors ligne ou pendant une maintenance, boutons désactivés et raison affichée) :
  − (`WINE_STOCK_CHANGED`, `opened`), + (`purchase`), « Add tasting » (`WINE_TASTING_SAVED`, date du jour par défaut,
  jamais future, « Bottle opened » coché s'il reste une bouteille). Une demande à la fois : événement
  `PWA-WIN_…_W<id>.json` et demande de rapatriement, statut lu toutes les 5 s (message du Mac tel quel), puis
  `cellar.json` relu jusqu'à sa republication (1 min au plus) ; « Pending » sur la fiche et la ligne jusque-là ; sans
  réponse après 2 min, l'écran le dit (suivi arrêté après 15 min, l'événement attend le Mac).
- Écrans du module Expenses : barre d'onglets en bas (`ExpensesModule.vue`, sans routeur) : Add (`AddView.vue`), Follow-up
  (`BudgetView.vue`), Expenses (`HistoryView.vue`) ; noms internes Budget et History dans le code.
- Le Mac calcule tout (réel, budget, non confirmé) : l'app ne fait aucun total ni agrégat. Seule exception (choix de
  Michel) : l'écart d'une ligne de Follow-up, budget − (réel + non confirmé).
- Budget (`BudgetView.vue`, barres `BudgetBar.vue`) : Month (mois courant du Mac, flèches ‹ › vers les 12 derniers mois
  de `months`, contrat v0.5, jamais additionnés ; rouvre sur le mois courant), Year to date (réel face au budget
  à date, barre jusqu'à lui) ou Year (réel face au budget de l'année, repère vertical au budget à date ; rien de
  répété entre les deux vues) ; choix gardé (`budget.period` : `month`, `ytd`, `year`).
  Réel plein, non confirmé hachuré, seule la part au-delà du budget en rouge. Écart « N left » / « N over » au budget
  de la vue : vert sous (100 − p) %, orange jusqu'à 100 %, rouge au-delà, rien sans budget ; p =
  `followUp.warningPercent` d'`AppParameters.json` (10 par défaut), lu avec la version, gardé
  (`followUp.warningPercent`, `src/features/expenses/services/followUpSettings.ts`).
  En-tête de période commun : `PeriodHeader.vue`.
- Hors suivi (contrat mobile v0.10) : cartes et catégories `tracked: false`, dépenses personnelles sans budget ni
  liaison. Add propose les sous-catégories suivies comme la carte choisie (changer de carte efface une sous-catégorie
  qui ne correspond plus) et choisit d'avance la seule possible, sinon la plus utilisée dans les saisies du
  propriétaire de `mobile.json` ; saisie `recorded` (« Recorded »), tout modifiable et annulable. Follow-up : une seule carte
  (pas de rupture de présentation, choix de Michel) : catégories suivies, puis intertitre « Personal », mêmes lignes
  sans barre (« No budget ») et total `untrackedTotals` du propriétaire (calculé par le Mac), dans les trois vues
  (Year = Year to date).
- Propriétaire (contrat mobile v0.4) : propriétaire de l'iPhone = `owner` de whoami (contrat 1.8.0), gardé pour l'usage
  hors ligne (`ht:<envId>:owner`). Add ne propose que ses cartes (`owner`) et ses sous-catégories (`owners`), Budget ne
  montre que ses sous-catégories (montants communs au ménage), History que ses saisies (`ownPaymentMeans`,
  `ownSubCategories`, `ownEntries`). Sans propriétaire, carte ou sous-catégorie : message explicite, pas de saisie.
  Une carte s'identifie par `cardId` (libellé unique par propriétaire seulement) ; pastille de sa couleur (`color`,
  neutre si `null`). Sous-catégorie retirée : dernier libellé connu (`subCategoryLabel`, `subCategoryLabels`). Après
  un refus, `mobile.json` est relu.
- Pièces reprises de HomeTools (`proxyClient`, `proxyKeyVault`, `environmentGuard`, `contracts/environment.ts`,
  `contracts/read.ts`, `contracts/appStatus.ts`, lecteurs `archive.ts`, `documentTags.ts` et `archiveSubFolders.ts` du module Documents,
  `wineCellar.ts` du module Wine cellar, `homeSummary.ts` du module Portfolio) : garder le même comportement ; une correction faite d'un côté se reporte de l'autre.
- Interface en anglais, commentaires en français. Champs à 16 px au moins (pas de zoom Safari), zones sûres
  (`--safe-top`, `--safe-bottom`), mode sombre selon l'iPhone.

## Étapes prévues (lot M2 côté iPhone)

1. Squelette : connexion, clé, lecture de `mobile.json` (fait).
2. Saisie d'une dépense avec file d'attente hors ligne, devise modifiable, onglets, History (fait).
3. Modification et annulation d'une saisie depuis History (`MOBILE_EXPENSE_SAVED`, `MOBILE_EXPENSE_CANCELLED`) (fait).
4. Réel face au budget : barres par sous-catégorie, part « non confirmé » hachurée, vue mois et vue année (fait).
5. Contrat mobile v0.4 : couleur des cartes, sous-catégories par propriétaire (fait).
6. Contrat mobile v0.5 : navigation sur les 12 derniers mois ; saisies annulées purgées chaque nuit par le Mac (fait).
7. Lot M3 (contrat v0.6, liaison au mouvement) : aucun nouveau champ ; mouvement lié affiché dans Expenses (date,
   texte, montant payé en positif, jamais comparé à la saisie ; rappel de la carte du paiement retiré ensuite, choix de Michel)
   (fait).
8. Date du paiement saisissable dans Add (aujourd'hui par défaut) et modifiable sur une saisie pas encore liée (fait).
9. Annulation d'une saisie liée, pas encore allouée (contrat mobile § 4.2, Backend d'abord) (fait).
10. Contrat mobile v0.9 : commerçant facultatif (`MerchantField.vue`) : partie cherchée dans `parties.json` (libellé et
    alias, sans casse ni accents) ou texte libre (`partyId` ou `partyName`, 100 caractères au plus), modifiable sur
    une saisie liée, affiché dans Expenses (fait).
11. Contrat mobile v0.10 : cartes et catégories hors suivi, état `recorded`, section Personal de Follow-up (fait).
12. Contrat mobile v0.12 : détail d'une sous-catégorie dans Follow-up (toucher une ligne, `DetailSheet.vue`) :
    lignes de `mobile/details.json` (`src/features/expenses/contracts/details.ts`, `src/features/expenses/services/mobileDetails.ts`) de la période
    montrée, dans l'ordre du Mac, commentaire sinon texte de la banque, « Unconfirmed », aucun total. Lu seulement à
    l'ouverture d'un détail, relu si son `generatedAt` diffère de celui de `mobile.json` ; copie gardée hors ligne
    (fait).

13. Lecture d'un ticket de caisse, lot R1 (contrat multi-environnements 1.9.0, proxy fait) : « Scan receipt » dans
    Add, préremplissage sans la carte (fait). Lot R2 : carte retrouvée par `cardDigits` (contrat mobile v0.13 ; v0.14 :
    cartes clôturées jamais publiées, rien à faire) (fait).
14. Lot M4, TWINT (contrat mobile v0.15, Backend fait) : entrée « TWINT » des cartes qui l'ont, `twint` des saisies,
    « TWINT » dans Expenses, capture d'écran TWINT lue par « Scan receipt » → entrée TWINT choisie (fait).

## Étapes prévues (accueil et nouveaux domaines, validé par Michel le 2026-12-04)

1. Code en modules `core/` et `features/expenses/`, sans changement de comportement (fait).
2. Contrat multi-environnements 1.10.0 (proxy fait ; lecteur iPhone à 1.10.1, fait) : capacités de domaine `portfolio`
   (HomeTools : pages Portfolio et Indicators ; iPhone : tuile Portfolio ; `true` pour Home, `false` pour Fantoine) et
   `documents` (`true` pour Home et Fantoine), à mettre dans `environments.json` **avant** de livrer le HomeTools qui
   les lit (absente = `false`).
3. Écran d'accueil (fait ; invisible tant qu'Expenses est le seul module) : une tuile par module autorisé par l'environnement et non masqué sur l'iPhone (réglage « Edit »
   propre à l'iPhone, `ht:<envId>:home`) ; avec plus d'un module, l'app s'ouvre **toujours** sur l'accueil (choix de
   Michel) et l'en-tête d'un module a une icône Home ; avec un seul module, ni accueil ni icône : l'app s'ouvre sur lui.
4. Portfolio et Documents en **lecture seule** (choix de Michel), même clé du proxy ; un contrat Backend par domaine
   (export publié par le Mac, l'iPhone ne calcule rien). Portfolio : `portfolio.json` tel quel, contrat portfolio
   1.2 (sous-totaux par type publiés par le Mac) (fait). Documents : contrat documents 1 (export dédié,
   fait), puis contrat documents 2, source unique avec HomeTools (fichiers d'archive d'origine, `size` ajouté) (fait ;
   `archive/documents.json` retiré par le Backend), puis 2.1 : `yearsUpdatedAt` dans `index.json` (fait).
5. Wine cellar (capacité `wineCellar` existante, aucun changement Backend ni proxy) : lot 1, lecture de la cave et
   photos gardées (fait) ; lot 2, gestes du cellier par événements `WIN` (contrat § 3), en ligne seulement, statut du
   Mac suivi et « Pending » jusqu'à la republication : « Bottle opened » avec dégustation, +1 / −1 bouteille, ajout
   d'une dégustation (fait). Création, modification, photos et données de base restent sur l'iPad ou le Mac.

## Backlog

- **Lecture d'un ticket de caisse** (validé par Michel, 2026-11-27 ; lots R1 et R2 faits) : bouton
  « Scan receipt » dans Add, photo réduite (~1500 px, JPEG) envoyée au proxy (`POST /api/receipt/read`, capacité à
  ajouter au contrat multi-environnements, canonique dans `../hometools-proxy`). Le proxy appelle l'API Claude (SDK
  Python `anthropic`, sortie JSON imposée : `date`, `time`, `amount`, `currency`, `cardDigits`, `merchant`, `null` si
  illisible) avec une clé API de la Claude Console (facturée à part de l'abonnement claude.ai, limite de dépense
  basse), rangée sur la machine du proxy seulement. Rien n'est gardé ; le formulaire est seulement prérempli, Michel
  confirme. Sortie : aussi `paymentMethod` (`card`, `cash`, `twint`, `other`) et `merchantBrand` (nom usuel, pour
  retrouver la partie dans `parties.json`).
  POC du 2026-11-28 (3 vrais tickets, photo 1500 px, effort `low`, script hors repo) : Opus 5.5 et Haiku 5.5 justes
  sur tous les champs utiles, cash reconnu ; Haiku 1,3 à 2,3 s pour environ 0,03 centime par ticket → **Haiku 5.5
  retenu**, à revoir sur des tickets plus difficiles (papier thermique pâli, froissé, devise, capture TWINT).
  Étape 2, carte : 4 derniers caractères de `CardInternalID` (champ Card existant, choix de Michel : rien à saisir),
  publiés par le Mac dans `paymentMeans[].cardDigits` de `mobile.json` (contrat mobile v0.13) ; aucune ou plusieurs
  cartes du propriétaire avec ces chiffres : carte choisie gardée, signalé.
- **TWINT, suite du lot M4** : vérifier sur 2 ou 3 vraies captures d'écran de confirmation TWINT que montant, date et
  commerçant sont bien lus (paiement à une personne compris).
- **Raccourci iOS « Transaction »** (iOS 17+, paiements Apple Pay par carte du Wallet, pas TWINT) : l'automatisation
  ouvre l'app avec Add prérempli (`?amount=…&card=…&merchant=…`) ; l'app lit ces paramètres à l'ouverture. À vérifier
  sur l'iPhone : disponibilité pour les cartes de Michel et données transmises.

## Règles de travail

- Fichiers complets et propres, prêts pour la production : aucun reliquat de POC, code de test ou code commenté transitoire.
- Travail par petites étapes : une modification, vérification (build + type-check), puis on continue.
- Michel décide de l'architecture : proposer les options et attendre son accord avant tout changement structurel.
- Ne pas commiter depuis une session (ni depuis VSCode) : préparer les modifications, puis Michel lance dans myTooling
  (projet iHomeTools) **Commit + Tag**, avec « Deliver afterwards » pour livrer. Commit + Tag refuse un dossier sans
  modification, et Deliver exige que HEAD soit exactement le dernier tag : un commit fait hors de myTooling bloque les deux
  jusqu'à la modification suivante.
- Ne jamais lire ni afficher de fichier `.env*` ou contenant des secrets.
