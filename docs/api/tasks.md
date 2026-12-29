# API — Tâches, filtres et tableau de bord

Contrat entre le front (`apps/front`) et le back (`apps/back`) pour la gestion des tâches, leur recherche et le tableau de bord.

> Toute modification de ce contrat passe par une PR relue par les deux membres de l'équipe.

Les conventions générales (préfixe `/api`, JSON, dates ISO 8601, format des erreurs, cookies) sont celles de [auth.md](./auth.md#conventions-générales). Les rôles `ADMIN` / `MEMBER` et la règle « non-membre → 404 » sont ceux de [projects.md](./projects.md#rôles-et-permissions).

**Toutes les routes de ce document exigent d'être connecté** : sans session valide → `401 UNAUTHENTICATED`.

---

## Permissions

Une tâche appartient toujours à **un seul projet**. Les droits dépendent du rôle dans ce projet.

| Action                                        | Non-membre | `MEMBER`                    | `ADMIN` |
| --------------------------------------------- | ---------- | --------------------------- | ------- |
| Voir les tâches du projet                     | ❌ 404     | ✅                          | ✅      |
| Créer une tâche                               | ❌ 404     | ✅                          | ✅      |
| Modifier une tâche (dont statut, assignation) | ❌ 404     | ✅                          | ✅      |
| Supprimer une tâche                           | ❌ 404     | ✅ seulement s'il l'a créée | ✅      |

Règles importantes :

- **Une tâche d'un autre projet est introuvable** : `GET /api/projects/A/tasks/<id d'une tâche du projet B>` → `404 TASK_NOT_FOUND`, même si l'utilisateur est membre de B. On ne peut pas atteindre une tâche en passant par un autre projet.
- **Le responsable (`assigneeId`) doit être membre du projet** au moment de l'assignation, sinon `400 ASSIGNEE_NOT_MEMBER`.
- Quand un membre quitte ou est retiré du projet, ses tâches deviennent non assignées (voir [projects.md](./projects.md)).
- Un identifiant de tâche mal formé (pas un UUID) est traité comme une tâche inexistante → `404`.

---

## Nouveaux codes d'erreur

| HTTP | `code`                | Message                                                              | Quand                                                    |
| ---- | --------------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| 400  | `ASSIGNEE_NOT_MEMBER` | « Le responsable doit etre membre du projet »                        | `assigneeId` désigne un utilisateur qui n'est pas membre |
| 403  | `FORBIDDEN`           | « Seul un administrateur ou le createur peut supprimer cette tache » | Un `MEMBER` supprime une tâche qu'il n'a pas créée       |
| 404  | `TASK_NOT_FOUND`      | « Tache introuvable »                                                | Tâche inexistante **ou** appartenant à un autre projet   |

---

## Retard (`overdue`)

Une tâche est **en retard** si :

- elle a une échéance (`dueDate` non `null`) ;
- son échéance est **strictement avant aujourd'hui** (une tâche due aujourd'hui n'est pas en retard) ;
- son statut n'est pas `DONE`.

Le champ `overdue` est **calculé par le back** à chaque réponse. Le front l'affiche (badge, couleur) sans refaire le calcul.

> **Limite connue** : « aujourd'hui » est la date du serveur en **UTC**. Entre minuit et 1 h (2 h en été) heure de Paris, une tâche peut apparaître en retard avec quelques heures d'avance. C'est acceptable pour ce projet et documenté dans le rapport qualité.

---

## Objet renvoyé par l'API

### `Task`

```json
{
  "id": "3c9a1f7e-2b4d-4e8a-9c6f-1d2e3f4a5b6c",
  "title": "Maquetter la page d'accueil",
  "description": "Version mobile et desktop",
  "status": "IN_PROGRESS",
  "priority": "HIGH",
  "dueDate": "2027-01-10",
  "overdue": false,
  "project": { "id": "0b8e6f2c-4a1d-4f3e-9c7b-2d5a8e1f3c64", "name": "Refonte du site" },
  "creator": {
    "id": "7f3c2a9e-1b4d-4c8e-9f2a-3d5e6b7c8a90",
    "name": "Kevin Martin",
    "username": "kevin_m"
  },
  "assignee": {
    "id": "a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
    "name": "Lea Dupont",
    "username": "lea_d"
  },
  "createdAt": "2026-12-29T09:00:00.000Z",
  "updatedAt": "2026-12-29T14:30:00.000Z"
}
```

| Champ         | Valeurs                                                           |
| ------------- | ----------------------------------------------------------------- |
| `status`      | `TODO` (À faire), `IN_PROGRESS` (En cours), `DONE` (Terminée)     |
| `priority`    | `LOW` (Basse), `NORMAL` (Normale), `HIGH` (Élevée)                |
| `description` | Texte ou `null`                                                   |
| `dueDate`     | Date sans heure `YYYY-MM-DD`, ou `null`                           |
| `assignee`    | Utilisateur (sans email) ou `null` si la tâche n'est pas assignée |
| `updatedAt`   | Date de dernière modification, mise à jour à chaque `PATCH`       |

Les traductions françaises des statuts et priorités sont faites par le front.

---

## Routes — Tâches d'un projet

### `GET /api/projects/:projectId/tasks` — Tâches du projet

🔑 Membre du projet.

Accepte **les mêmes filtres** que [`GET /api/tasks`](#filtres-combinables), sauf `projectId` (déjà dans l'URL). C'est la route utilisée par le kanban.

| HTTP    | Corps                                |
| ------- | ------------------------------------ |
| **200** | `{ "tasks": Task[] }`                |
| 400     | `VALIDATION_ERROR` (filtre invalide) |
| 401     | `UNAUTHENTICATED`                    |
| 404     | `PROJECT_NOT_FOUND`                  |

---

### `POST /api/projects/:projectId/tasks` — Créer une tâche

🔑 Membre du projet. L'utilisateur connecté devient le créateur (`creator`).

**Corps**

```json
{
  "title": "Maquetter la page d'accueil",
  "description": "Version mobile et desktop",
  "priority": "HIGH",
  "status": "TODO",
  "dueDate": "2027-01-10",
  "assigneeId": "a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d"
}
```

| Champ         | Règle                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `title`       | **Obligatoire**, espaces retirés aux extrémités, 1 à 200 caractères                                                            |
| `description` | Optionnel, 5000 caractères max, vide / `null` / absent = pas de description                                                    |
| `priority`    | Optionnel, `LOW` / `NORMAL` / `HIGH`, `NORMAL` par défaut                                                                      |
| `status`      | Optionnel, `TODO` / `IN_PROGRESS` / `DONE`, `TODO` par défaut                                                                  |
| `dueDate`     | Optionnel, date `YYYY-MM-DD` valide, `null` ou absent = pas d'échéance. Une date passée est acceptée (la tâche sera en retard) |
| `assigneeId`  | Optionnel, UUID d'un **membre du projet**, `null` ou absent = non assignée                                                     |

| HTTP    | Corps                            |
| ------- | -------------------------------- |
| **201** | `{ "task": Task }`               |
| 400     | `VALIDATION_ERROR` avec `fields` |
| 400     | `ASSIGNEE_NOT_MEMBER`            |
| 401     | `UNAUTHENTICATED`                |
| 404     | `PROJECT_NOT_FOUND`              |

---

### `GET /api/projects/:projectId/tasks/:taskId` — Détail d'une tâche

🔑 Membre du projet.

| HTTP    | Corps                                   |
| ------- | --------------------------------------- |
| **200** | `{ "task": Task }`                      |
| 401     | `UNAUTHENTICATED`                       |
| 404     | `PROJECT_NOT_FOUND` ou `TASK_NOT_FOUND` |

---

### `PATCH /api/projects/:projectId/tasks/:taskId` — Modifier une tâche

🔑 Membre du projet.

**Corps** (au moins un champ) : mêmes champs et mêmes règles que la création. Envoyer `null` pour `description`, `dueDate` ou `assigneeId` les efface.

Exemple : déplacer une carte dans le kanban.

```json
{ "status": "DONE" }
```

`updatedAt` est mis à jour à chaque modification réussie.

| HTTP    | Corps                                   |
| ------- | --------------------------------------- |
| **200** | `{ "task": Task }`                      |
| 400     | `VALIDATION_ERROR` avec `fields`        |
| 400     | `ASSIGNEE_NOT_MEMBER`                   |
| 401     | `UNAUTHENTICATED`                       |
| 404     | `PROJECT_NOT_FOUND` ou `TASK_NOT_FOUND` |

---

### `DELETE /api/projects/:projectId/tasks/:taskId` — Supprimer une tâche

🔑 `ADMIN` du projet, **ou** le créateur de la tâche.

Suppression **définitive**. Le front doit demander une confirmation avant d'appeler cette route.

| HTTP    | Corps                                   |
| ------- | --------------------------------------- |
| **204** | Aucun corps                             |
| 401     | `UNAUTHENTICATED`                       |
| 403     | `FORBIDDEN`                             |
| 404     | `PROJECT_NOT_FOUND` ou `TASK_NOT_FOUND` |

---

## Routes — Toutes mes tâches

### `GET /api/tasks` — Tâches de tous mes projets

Renvoie les tâches de **tous les projets dont l'utilisateur est membre**, jamais celles des autres projets.

#### Filtres combinables

Tous les filtres sont **optionnels** et passés dans l'URL. Ils se combinent avec un **ET** logique.

```
GET /api/tasks?status=TODO&priority=HIGH&assigneeId=me&dueBefore=2027-01-31&q=maquette
```

| Paramètre    | Valeurs                                                    | Effet                                                            |
| ------------ | ---------------------------------------------------------- | ---------------------------------------------------------------- |
| `projectId`  | UUID                                                       | Tâches de ce projet seulement                                    |
| `status`     | `TODO` / `IN_PROGRESS` / `DONE`                            | Tâches de ce statut                                              |
| `priority`   | `LOW` / `NORMAL` / `HIGH`                                  | Tâches de cette priorité                                         |
| `assigneeId` | UUID, `me` ou `none`                                       | Assignées à cet utilisateur / à moi / non assignées              |
| `dueAfter`   | `YYYY-MM-DD`                                               | Échéance **le** ou **après** cette date                          |
| `dueBefore`  | `YYYY-MM-DD`                                               | Échéance **le** ou **avant** cette date                          |
| `overdue`    | `true` / `false`                                           | Seulement les tâches en retard / pas en retard                   |
| `q`          | Texte, 1 à 100 caractères (espaces retirés aux extrémités) | Le **titre** contient ce texte, sans tenir compte des majuscules |

Règles :

- Un paramètre invalide (statut inconnu, date mal formée, `dueAfter` après `dueBefore`…) → `400 VALIDATION_ERROR` avec `fields`.
- Avec `dueAfter` ou `dueBefore`, les tâches sans échéance sont exclues.
- Un `projectId` dont l'utilisateur n'est pas membre donne une **liste vide** (pas d'erreur, pour ne pas révéler que le projet existe).
- **Aucun résultat** → `200` avec `{ "tasks": [] }`. Le front affiche alors un état vide (« Aucune tache ne correspond a vos criteres »).

**Tri** : par échéance croissante (les tâches sans échéance à la fin), puis par date de création croissante.

> **Limite connue** : pas de pagination. Le volume visé (quelques centaines de tâches par utilisateur) le permet ; les tests de performance mesurent le temps de réponse de cette route.

| HTTP    | Corps                                |
| ------- | ------------------------------------ |
| **200** | `{ "tasks": Task[] }`                |
| 400     | `VALIDATION_ERROR` (filtre invalide) |
| 401     | `UNAUTHENTICATED`                    |

---

## Route — Tableau de bord

### `GET /api/dashboard` — Synthèse de mes projets

Calculé sur les tâches de **tous les projets dont l'utilisateur est membre**.

```json
{
  "counts": { "TODO": 4, "IN_PROGRESS": 2, "DONE": 7, "total": 13 },
  "assignedToMe": 3,
  "overdue": { "count": 2, "tasks": [Task] },
  "dueSoon": { "count": 1, "tasks": [Task] }
}
```

| Champ          | Contenu                                                                                                                           |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `counts`       | Nombre de tâches par statut, et total                                                                                             |
| `assignedToMe` | Nombre de tâches **non terminées** assignées à l'utilisateur                                                                      |
| `overdue`      | Tâches en retard : nombre total, et les **5** plus anciennes échéances                                                            |
| `dueSoon`      | Tâches non terminées dont l'échéance est **entre aujourd'hui et dans 7 jours** (inclus) : nombre total, et les **5** plus proches |

Pour afficher la liste complète, le front appelle `GET /api/tasks?overdue=true`, ou `GET /api/tasks?dueAfter=<aujourd'hui>&dueBefore=<dans 7 jours>&status=…`.

Un utilisateur sans projet reçoit des compteurs à `0` et des listes vides.

| HTTP    | Corps             |
| ------- | ----------------- |
| **200** | Objet ci-dessus   |
| 401     | `UNAUTHENTICATED` |

---

## Schémas Zod partagés (`@eflowproject/shared`)

| Schéma               | Utilisé par                                                         |
| -------------------- | ------------------------------------------------------------------- |
| `taskStatusSchema`   | Statut (`TODO` / `IN_PROGRESS` / `DONE`)                            |
| `taskPrioritySchema` | Priorité (`LOW` / `NORMAL` / `HIGH`)                                |
| `createTaskSchema`   | `POST /api/projects/:projectId/tasks`                               |
| `updateTaskSchema`   | `PATCH /api/projects/:projectId/tasks/:taskId`                      |
| `taskQuerySchema`    | Filtres de `GET /api/tasks` et `GET /api/projects/:projectId/tasks` |

---

## Ordre d'implémentation côté back

1. Schémas Zod + tests unitaires
2. `POST` + `GET` des tâches d'un projet, `GET` d'une tâche (404 pour une tâche d'un autre projet)
3. `PATCH` (assignation à un membre, `updatedAt`) + `DELETE` (créateur ou `ADMIN`)
4. Filtres et recherche (`taskQuerySchema`, `GET /api/tasks`)
5. `GET /api/dashboard`
