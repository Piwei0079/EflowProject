# API — Projets et membres

Contrat entre le front (`apps/front`) et le back (`apps/back`) pour la gestion des projets, de leurs membres et des rôles.

> Toute modification de ce contrat passe par une PR relue par les deux membres de l'équipe.

Les conventions générales (préfixe `/api`, JSON, dates ISO 8601, format des erreurs, cookies) sont celles de [auth.md](./auth.md#conventions-générales).

**Toutes les routes de ce document exigent d'être connecté** : sans session valide → `401 UNAUTHENTICATED` (voir [renouvellement de session](./auth.md#renouvellement-de-session-côté-front)).

---

## Rôles et permissions

Chaque membre d'un projet a un rôle : `ADMIN` ou `MEMBER`. Le créateur d'un projet en devient automatiquement `ADMIN`.

| Action                                     | Non-membre | `MEMBER`              | `ADMIN` |
| ------------------------------------------ | ---------- | --------------------- | ------- |
| Créer un projet                            | ✅         | ✅                    | ✅      |
| Voir le projet et ses membres              | ❌ 404     | ✅                    | ✅      |
| Modifier le projet (nom, description, fin) | ❌ 404     | ❌ 403                | ✅      |
| Supprimer le projet                        | ❌ 404     | ❌ 403                | ✅      |
| Ajouter un membre                          | ❌ 404     | ❌ 403                | ✅      |
| Changer le rôle d'un membre                | ❌ 404     | ❌ 403                | ✅      |
| Retirer un membre                          | ❌ 404     | ✅ lui-même (quitter) | ✅      |

Règles importantes :

- **Un non-membre reçoit `404`, jamais `403`** : un utilisateur extérieur ne doit pas pouvoir deviner qu'un projet existe en essayant des identifiants.
- **Un membre sans le bon rôle reçoit `403 FORBIDDEN`** : il sait déjà que le projet existe.
- **Un projet a toujours au moins un `ADMIN`** : rétrograder ou retirer le dernier admin (y compris lui-même) → `409 LAST_ADMIN`. Pour partir, le dernier admin doit d'abord nommer un autre admin, ou supprimer le projet.
- Un identifiant de projet mal formé (pas un UUID) est traité comme un projet inexistant → `404`.

---

## Nouveaux codes d'erreur

S'ajoutent à ceux de [auth.md](./auth.md#format-des-erreurs-toute-lapi).

| HTTP | `code`              | Message                                              | Quand                                             |
| ---- | ------------------- | ---------------------------------------------------- | ------------------------------------------------- |
| 403  | `FORBIDDEN`         | « Action reservee aux administrateurs du projet »    | Un `MEMBER` tente une action réservée aux `ADMIN` |
| 404  | `PROJECT_NOT_FOUND` | « Projet introuvable »                               | Projet inexistant **ou** utilisateur non membre   |
| 404  | `USER_NOT_FOUND`    | « Aucun utilisateur avec ce pseudo »                 | Ajout d'un membre dont le pseudo n'existe pas     |
| 404  | `MEMBER_NOT_FOUND`  | « Membre introuvable »                               | L'utilisateur visé n'est pas membre du projet     |
| 409  | `ALREADY_MEMBER`    | « Cet utilisateur est deja membre du projet »        | Ajout d'un utilisateur déjà membre                |
| 409  | `LAST_ADMIN`        | « Un projet doit garder au moins un administrateur » | Rétrogradation ou retrait du dernier `ADMIN`      |

---

## Objets renvoyés par l'API

### `ProjectSummary` (liste des projets)

```json
{
  "id": "0b8e6f2c-4a1d-4f3e-9c7b-2d5a8e1f3c64",
  "name": "Refonte du site",
  "description": "Nouvelle version du site vitrine",
  "endDate": "2027-03-31",
  "myRole": "ADMIN",
  "memberCount": 3,
  "taskCounts": { "TODO": 4, "IN_PROGRESS": 2, "DONE": 7 },
  "createdAt": "2026-12-12T09:00:00.000Z",
  "updatedAt": "2026-12-12T09:00:00.000Z"
}
```

- `description` et `endDate` peuvent valoir `null`.
- `endDate` est une **date sans heure** (`YYYY-MM-DD`).
- `myRole` : rôle de l'utilisateur connecté dans ce projet (pour afficher ou masquer les boutons d'admin).

### `Project` (détail d'un projet)

Les mêmes champs que `ProjectSummary`, avec `members` à la place de `memberCount` :

```json
{
  "id": "0b8e6f2c-4a1d-4f3e-9c7b-2d5a8e1f3c64",
  "name": "Refonte du site",
  "description": "Nouvelle version du site vitrine",
  "endDate": "2027-03-31",
  "myRole": "ADMIN",
  "members": [Member],
  "taskCounts": { "TODO": 4, "IN_PROGRESS": 2, "DONE": 7 },
  "createdAt": "2026-12-12T09:00:00.000Z",
  "updatedAt": "2026-12-12T09:00:00.000Z"
}
```

### `Member`

```json
{
  "user": {
    "id": "7f3c2a9e-1b4d-4c8e-9f2a-3d5e6b7c8a90",
    "name": "Kevin Martin",
    "username": "kevin_m"
  },
  "role": "ADMIN",
  "joinedAt": "2026-12-12T09:00:00.000Z"
}
```

L'email des membres n'est **pas** renvoyé : les membres d'un projet voient le nom et le pseudo des autres, jamais leur adresse e-mail.

---

## Routes — Projets

### `GET /api/projects` — Mes projets

Renvoie **uniquement** les projets dont l'utilisateur connecté est membre, du plus récemment modifié au plus ancien.

| HTTP    | Corps                              |
| ------- | ---------------------------------- |
| **200** | `{ "projects": ProjectSummary[] }` |
| 401     | `UNAUTHENTICATED`                  |

---

### `POST /api/projects` — Créer un projet

**Corps**

```json
{
  "name": "Refonte du site",
  "description": "Nouvelle version du site vitrine",
  "endDate": "2027-03-31"
}
```

| Champ         | Règle                                                                      |
| ------------- | -------------------------------------------------------------------------- |
| `name`        | Obligatoire, espaces retirés aux extrémités, 1 à 100 caractères            |
| `description` | Optionnel, 2000 caractères max, `null` ou absent = pas de description      |
| `endDate`     | Optionnel, date `YYYY-MM-DD` valide, `null` ou absent = pas de date de fin |

L'utilisateur connecté devient `ADMIN` du projet.

| HTTP    | Corps                            |
| ------- | -------------------------------- |
| **201** | `{ "project": Project }`         |
| 400     | `VALIDATION_ERROR` avec `fields` |
| 401     | `UNAUTHENTICATED`                |

---

### `GET /api/projects/:projectId` — Détail d'un projet

🔑 Membre du projet.

| HTTP    | Corps                    |
| ------- | ------------------------ |
| **200** | `{ "project": Project }` |
| 401     | `UNAUTHENTICATED`        |
| 404     | `PROJECT_NOT_FOUND`      |

---

### `PATCH /api/projects/:projectId` — Modifier un projet

🔑 `ADMIN` du projet.

**Corps** (au moins un champ) : mêmes champs et mêmes règles que la création. Envoyer `null` pour `description` ou `endDate` les efface.

```json
{ "endDate": null }
```

| HTTP    | Corps                            |
| ------- | -------------------------------- |
| **200** | `{ "project": Project }`         |
| 400     | `VALIDATION_ERROR` avec `fields` |
| 401     | `UNAUTHENTICATED`                |
| 403     | `FORBIDDEN`                      |
| 404     | `PROJECT_NOT_FOUND`              |

---

### `DELETE /api/projects/:projectId` — Supprimer un projet

🔑 `ADMIN` du projet.

Supprime **définitivement** le projet, ses membres et **toutes ses tâches**. Le front doit demander une confirmation avant d'appeler cette route.

| HTTP    | Corps               |
| ------- | ------------------- |
| **204** | Aucun corps         |
| 401     | `UNAUTHENTICATED`   |
| 403     | `FORBIDDEN`         |
| 404     | `PROJECT_NOT_FOUND` |

---

## Routes — Membres

### `GET /api/projects/:projectId/members` — Membres du projet

🔑 Membre du projet.

Triés par rôle (`ADMIN` d'abord) puis par nom.

| HTTP    | Corps                     |
| ------- | ------------------------- |
| **200** | `{ "members": Member[] }` |
| 401     | `UNAUTHENTICATED`         |
| 404     | `PROJECT_NOT_FOUND`       |

---

### `POST /api/projects/:projectId/members` — Ajouter un membre

🔑 `ADMIN` du projet.

On ajoute un utilisateur **qui a déjà un compte**, par son pseudo exact (voir [`username` dans auth.md](./auth.md)). Il n'y a pas de recherche ni d'autocomplétion : l'admin doit connaître le pseudo, comme sur GitHub.

**Corps**

```json
{ "username": "lea_d", "role": "MEMBER" }
```

| Champ      | Règle                                                                      |
| ---------- | -------------------------------------------------------------------------- |
| `username` | Obligatoire, normalisé comme à l'inscription (espaces retirés, minuscules) |
| `role`     | Optionnel, `ADMIN` ou `MEMBER`, `MEMBER` par défaut                        |

| HTTP    | Corps                            |
| ------- | -------------------------------- |
| **201** | `{ "member": Member }`           |
| 400     | `VALIDATION_ERROR` avec `fields` |
| 401     | `UNAUTHENTICATED`                |
| 403     | `FORBIDDEN`                      |
| 404     | `PROJECT_NOT_FOUND`              |
| 404     | `USER_NOT_FOUND`                 |
| 409     | `ALREADY_MEMBER`                 |

> **Choix assumé** : `USER_NOT_FOUND` révèle à un `ADMIN` si un pseudo existe. C'est nécessaire pour que l'ajout de membres soit utilisable, et c'est sans gravité : un pseudo est public par nature, contrairement à un email. La route est réservée aux admins d'un projet, donc à des utilisateurs connectés.

---

### `PATCH /api/projects/:projectId/members/:userId` — Changer le rôle d'un membre

🔑 `ADMIN` du projet.

**Corps**

```json
{ "role": "ADMIN" }
```

| HTTP    | Corps                                         |
| ------- | --------------------------------------------- |
| **200** | `{ "member": Member }`                        |
| 400     | `VALIDATION_ERROR` avec `fields`              |
| 401     | `UNAUTHENTICATED`                             |
| 403     | `FORBIDDEN`                                   |
| 404     | `PROJECT_NOT_FOUND` ou `MEMBER_NOT_FOUND`     |
| 409     | `LAST_ADMIN` (rétrograder le dernier `ADMIN`) |

---

### `DELETE /api/projects/:projectId/members/:userId` — Retirer un membre / quitter le projet

🔑 `ADMIN` du projet, **ou** le membre lui-même (`:userId` = son propre id) pour quitter le projet.

Les tâches de ce projet assignées au membre retiré deviennent **non assignées** (`assigneeId: null`). Les tâches qu'il a créées restent dans le projet.

| HTTP    | Corps                                                  |
| ------- | ------------------------------------------------------ |
| **204** | Aucun corps                                            |
| 401     | `UNAUTHENTICATED`                                      |
| 403     | `FORBIDDEN` (un `MEMBER` qui retire quelqu'un d'autre) |
| 404     | `PROJECT_NOT_FOUND` ou `MEMBER_NOT_FOUND`              |
| 409     | `LAST_ADMIN` (retrait du dernier `ADMIN`)              |

---

## Schémas Zod partagés (`@eflowproject/shared`)

| Schéma                   | Utilisé par                                      |
| ------------------------ | ------------------------------------------------ |
| `createProjectSchema`    | `POST /api/projects`                             |
| `updateProjectSchema`    | `PATCH /api/projects/:projectId`                 |
| `addMemberSchema`        | `POST /api/projects/:projectId/members`          |
| `updateMemberRoleSchema` | `PATCH /api/projects/:projectId/members/:userId` |

---

## Ordre d'implémentation côté back

1. Schémas Zod + tests unitaires
2. `POST /projects` + `GET /projects` (le créateur devient `ADMIN`)
3. Middleware `requireProjectRole(...)` + `GET /projects/:projectId` (404 pour un non-membre)
4. `PATCH` + `DELETE /projects/:projectId` (403 pour un `MEMBER`)
5. Routes des membres + règle du dernier `ADMIN`
