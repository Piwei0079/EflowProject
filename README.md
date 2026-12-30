# TaskFlow

Application web de gestion de tâches et de projets en équipe : projets avec membres et rôles, tâches en kanban, filtres et recherche, tableau de bord.

Projet EFREI M1-DEV1, réalisé en binôme. L'accent est mis sur la **stratégie de tests** : tests unitaires, d'intégration, de sécurité et de performance, intégration continue et couverture de code.

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Stack technique](#stack-technique)
- [Structure du dépôt](#structure-du-dépôt)
- [Prérequis](#prérequis)
- [Installation](#installation)
- [Lancer l'application](#lancer-lapplication)
- [Comptes de démonstration](#comptes-de-démonstration)
- [Tests](#tests)
- [Intégration continue](#intégration-continue)
- [Documentation](#documentation)
- [Dépannage](#dépannage)
- [Équipe et méthode de travail](#équipe-et-méthode-de-travail)

---

## Fonctionnalités

| Domaine         | Ce que l'application permet                                                                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compte          | Inscription (nom, pseudo, email, mot de passe), connexion, profil modifiable, changement de mot de passe, déconnexion                                                                         |
| Projets         | Création (nom, description, date de fin), modification et suppression par un administrateur                                                                                                   |
| Membres         | Ajout d'un membre par son pseudo, rôles `ADMIN` / `MEMBER`, départ d'un projet ; un projet garde toujours au moins un administrateur                                                          |
| Tâches          | Titre obligatoire, description, priorité (basse, normale, élevée), statut (à faire, en cours, terminée), échéance, responsable choisi parmi les membres, date de modification, retard calculé |
| Filtres         | Filtres combinables par statut, priorité, projet, responsable et échéance ; recherche par mot-clé dans le titre                                                                               |
| Tableau de bord | Compteurs par statut, tâches qui me sont assignées, tâches en retard, échéances des 7 prochains jours                                                                                         |

**Sécurité** : sessions par cookies `HttpOnly`, mots de passe hachés avec bcrypt, limitation des tentatives de connexion, en-têtes HTTP de sécurité, et aucun accès aux projets dont on n'est pas membre.

## Stack technique

| Couche           | Technologies                                                                       |
| ---------------- | ---------------------------------------------------------------------------------- |
| Front            | React, TypeScript, Vite, Tailwind CSS                                              |
| Back             | Node.js 24, Express 5, TypeScript                                                  |
| Base de données  | PostgreSQL 18 (Docker), Prisma 7                                                   |
| Validation       | Zod 4, schémas partagés entre le front et le back (`packages/shared`)              |
| Authentification | JWT (15 min) dans un cookie `HttpOnly` + jeton de renouvellement (7 jours), bcrypt |
| Tests            | Vitest, Supertest, couverture v8, k6 (performance)                                 |
| Qualité          | Prettier, ESLint (front), TypeScript strict, GitHub Actions                        |

## Structure du dépôt

```
.
├── apps/
│   ├── back/                 API Express
│   │   ├── prisma/           schéma, migrations, seed (jeu de données de démo)
│   │   ├── src/
│   │   │   ├── lib/          Prisma, JWT, dates, erreurs
│   │   │   ├── middlewares/  authentification, rôles, validation, limiteur, erreurs
│   │   │   └── modules/      auth, projects, tasks, dashboard
│   │   └── tests/            tests unitaires, d'intégration et de sécurité
│   └── front/                application React
├── packages/
│   └── shared/               schémas Zod et types partagés (+ leurs tests unitaires)
├── perf/                     tests de performance k6 et leurs rapports
├── docs/api/                 contrat de l'API (auth, projets, tâches)
├── docker-compose.yml        bases PostgreSQL de développement et de test
└── .github/workflows/        intégration continue
```

C'est un monorepo avec des **workspaces npm** : un seul `npm install` à la racine installe tout.

## Prérequis

| Outil                                        | Version    | Vérifier avec            |
| -------------------------------------------- | ---------- | ------------------------ |
| Node.js                                      | 24         | `node -v`                |
| npm                                          | 10 ou plus | `npm -v`                 |
| Docker (Docker Desktop sur Windows / macOS)  | récent     | `docker compose version` |
| k6 (seulement pour les tests de performance) | 1.4.2      | `k6 version`             |

Sous Windows, le projet est développé et testé dans **WSL2** (Ubuntu) avec Docker Desktop.

## Installation

### 1. Cloner et installer les dépendances

```bash
git clone https://github.com/Piwei0079/EflowProject.git
cd EflowProject
npm install
```

`npm install` génère aussi le client Prisma (`postinstall`).

### 2. Créer les fichiers d'environnement

Les fichiers `.env` ne sont **jamais** commités. On les crée à partir des modèles :

```bash
cp .env.example .env
cp apps/back/.env.example apps/back/.env
cp apps/back/.env.test.example apps/back/.env.test
```

Puis **générer un secret JWT** pour chacun des deux fichiers du back :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copier le résultat dans `JWT_ACCESS_SECRET` de `apps/back/.env`. Relancer la commande et copier le **second** résultat dans `apps/back/.env.test`. Le back refuse de démarrer si le secret fait moins de 32 caractères.

| Fichier               | Rôle                                                                     |
| --------------------- | ------------------------------------------------------------------------ |
| `.env`                | Identifiants PostgreSQL utilisés par `docker-compose.yml`                |
| `apps/back/.env`      | Back en développement : base sur le port 5432, secret JWT, port de l'API |
| `apps/back/.env.test` | Tests : base dédiée sur le port 5433, autre secret JWT                   |

Si vous changez `POSTGRES_PASSWORD` dans `.env`, reportez-le dans les deux `DATABASE_URL`.

### 3. Démarrer les bases de données

```bash
docker compose up -d
```

Deux conteneurs PostgreSQL démarrent :

- `db` (port **5432**) : base de développement, ses données sont conservées dans un volume ;
- `db-test` (port **5433**) : base de test, en mémoire (`tmpfs`), remise à zéro à chaque lancement des tests.

### 4. Créer les tables et charger les données de démo

```bash
npm run db:deploy -w apps/back
npm run db:seed -w apps/back
```

Le seed **efface toute la base de développement**, puis crée 4 comptes, 4 projets et 511 tâches (voir [Comptes de démonstration](#comptes-de-démonstration)). Il refuse de s'exécuter si `NODE_ENV=production`.

## Lancer l'application

Dans deux terminaux séparés :

```bash
npm run dev:back     # API sur http://localhost:3000
npm run dev:front    # application sur http://localhost:5173
```

Ouvrir http://localhost:5173. Le front appelle l'API via le proxy de Vite (`/api` vers `localhost:3000`), ce qui permet aux cookies de session de fonctionner sans configuration CORS.

Vérifier que l'API et la base répondent :

```bash
curl http://localhost:3000/api/health
# {"status":"ok","database":"up"}
```

## Comptes de démonstration

Créés par `npm run db:seed -w apps/back`. Ce sont des **comptes fictifs de démonstration** : leur mot de passe est public et n'a de valeur que sur une base locale.

Mot de passe commun : `Demo-TaskFlow-2027!`

| Email               | Pseudo  | Contenu                                                                                                 |
| ------------------- | ------- | ------------------------------------------------------------------------------------------------------- |
| `alice@example.com` | `alice` | Admin de « Site vitrine » et « Outils internes » : 10 tâches, dont des retards et des échéances proches |
| `bob@example.com`   | `bob`   | Membre de « Site vitrine », responsable de 3 tâches                                                     |
| `chloe@example.com` | `chloe` | Seule dans « Projet de Chloe » : sert à vérifier qu'Alice et Bob ne voient pas ses tâches               |
| `perf@example.com`  | `perf`  | « Projet perf » avec 500 tâches, utilisé par les tests de performance                                   |

Les échéances sont calculées par rapport au jour du seed : il y a toujours des tâches en retard et des échéances proches à montrer.

## Tests

| Catégorie   | Préfixe des identifiants | Outil              | Emplacement                                |
| ----------- | ------------------------ | ------------------ | ------------------------------------------ |
| Unitaires   | `UNIT-`                  | Vitest             | `packages/shared/tests`, `apps/back/tests` |
| Intégration | `INT-`                   | Vitest + Supertest | `apps/back/tests`                          |
| Sécurité    | `SEC-`                   | Vitest + Supertest | `apps/back/tests`                          |
| Performance | `PERF-`                  | k6                 | `perf/scenarios`                           |

Chaque test porte son identifiant dans son titre (par exemple `SEC-TASK-05 : une tache d'un autre projet est introuvable via ce projet (IDOR)`), ce qui permet de le retrouver depuis le cahier de tests.

### Tests unitaires, d'intégration et de sécurité

Docker doit tourner (`docker compose up -d`) : les tests d'intégration utilisent la vraie base PostgreSQL de test.

```bash
npm test                 # tous les workspaces
npm run test:coverage    # idem + rapport de couverture et seuils minimum
```

Pour un seul workspace ou un seul fichier :

```bash
npm run test -w apps/back
npm run test -w packages/shared
npx vitest run tests/tasks.test.ts    # depuis apps/back
```

À chaque lancement, la base de test est **recréée** (`prisma migrate reset`) puis **vidée avant chaque test** : les tests ne dépendent jamais les uns des autres. Par sécurité, ils refusent de s'exécuter sur une base dont le nom ne contient pas `_test`.

**Couverture** : le rapport HTML est généré dans `apps/back/coverage/index.html` et `packages/shared/coverage/index.html`. La commande échoue si la couverture passe sous les seuils :

| Workspace         | Lignes | Instructions | Fonctions | Branches |
| ----------------- | ------ | ------------ | --------- | -------- |
| `apps/back`       | 90 %   | 90 %         | 90 %      | 80 %     |
| `packages/shared` | 90 %   | 90 %         | 90 %      | 90 %     |

### Tests de performance (k6)

**Installer k6 1.4.2** (sans `sudo`, en extrayant le binaire de l'image Docker officielle) :

```bash
mkdir -p ~/.local/bin
id=$(docker create grafana/k6:1.4.2)
docker cp "$id":/usr/bin/k6 ~/.local/bin/k6
docker rm "$id"
k6 version
```

Si `k6` n'est pas trouvé, ajouter `~/.local/bin` au `PATH`. On n'utilise pas k6 directement en conteneur : sous WSL2, un conteneur Docker Desktop ne peut pas joindre un back lancé dans WSL.

**Lancer les 11 scénarios** (environ 7 minutes) :

```bash
npm run db:seed -w apps/back   # le compte perf et ses 500 taches
npm run dev:back               # dans un autre terminal, a laisser ouvert
npm run test:perf
```

Un rapport par scénario (`.txt` lisible et `.json` chiffré) est écrit dans `perf/results/<date>/`. Les rapports de référence, avant et après correction de l'anomalie de performance sur bcrypt, sont conservés dans `perf/results/1-avant-bcrypt-natif` et `perf/results/2-apres-bcrypt-natif`.

Le limiteur de connexion garde ses compteurs en mémoire. Si un scénario échoue avec une erreur 429 à la connexion, relancer le back pour les remettre à zéro.

## Intégration continue

À chaque push et à chaque pull request, GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) exécute :

1. `npm ci`
2. vérification du formatage (`npm run format:check`)
3. vérification des types (`npm run typecheck`)
4. lint du front
5. tests avec couverture et seuils (`npm run test:coverage`), sur une base PostgreSQL de CI
6. build du front

Le rapport de couverture est publié comme **artefact** de chaque exécution (onglet _Actions_, artefact « Rapport de couverture », conservé 30 jours).

La branche `main` est protégée : pas de push direct, une pull request relue et approuvée par l'autre membre de l'équipe, une CI verte et une branche à jour sont obligatoires.

## Documentation

| Document                                     | Contenu                                                                |
| -------------------------------------------- | ---------------------------------------------------------------------- |
| [docs/api/auth.md](docs/api/auth.md)         | Conventions de l'API, format des erreurs, comptes, sessions et cookies |
| [docs/api/projects.md](docs/api/projects.md) | Projets, membres, rôles et matrice des permissions                     |
| [docs/api/tasks.md](docs/api/tasks.md)       | Tâches, filtres combinables, recherche, retard et tableau de bord      |

## Dépannage

| Symptôme                                                            | Cause probable et solution                                                                             |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `P1001: Can't reach database server`, `"database":"down"`           | Docker est arrêté : démarrer Docker Desktop puis `docker compose up -d`                                |
| `JWT_ACCESS_SECRET absent ou trop court`                            | Générer un secret de 32 caractères ou plus (voir [Installation](#2-créer-les-fichiers-denvironnement)) |
| `DATABASE_URL manquante`                                            | Le fichier `apps/back/.env` (ou `.env.test`) n'existe pas                                              |
| Erreurs 500 ou types Prisma introuvables après un `git pull`        | Le schéma Prisma a changé : `npm run db:generate -w apps/back`, puis `npm run db:deploy -w apps/back`  |
| Les tests échouent sur une migration après un changement de branche | Recréer la base de test : `docker compose up -d --force-recreate db-test`                              |
| Connexion refusée avec une erreur 429                               | Trop de tentatives : attendre 15 minutes ou relancer le back (compteurs en mémoire)                    |

## Équipe et méthode de travail

| Membre                                                           | Rôle principal                                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Pierre-Yves Le Gall ([@Piwei0079](https://github.com/Piwei0079)) | Back (API, base de données), tests unitaires, d'intégration, de sécurité et de performance |
| [@Sivva2](https://github.com/Sivva2)                             | Front (interface React), tests E2E                                                         |

- Une branche par fonctionnalité (`feat/...`, `test/...`, `docs/...`), messages de commit au format [Conventional Commits](https://www.conventionalcommits.org/fr/).
- Le contrat de l'API (`docs/api/`) est écrit et relu **avant** le code : le front et le back travaillent en parallèle sur la même base.
- Chaque pull request est relue par l'autre membre avant d'être fusionnée.
