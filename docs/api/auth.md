# API — Authentification

Contrat entre le front (`apps/front`) et le back (`apps/back`) pour l'inscription, la connexion, la session et le profil.

> Toute modification de ce contrat passe par une PR relue par les deux membres de l'équipe.

---

## Conventions générales

| Élément          | Règle                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Préfixe          | Toutes les routes commencent par `/api`                                                                                        |
| Format           | Requêtes et réponses en JSON (`Content-Type: application/json`)                                                                |
| Authentification | JWT dans un cookie `httpOnly` (voir [Cookies](#cookies)) — jamais dans le `localStorage` ni dans un header envoyé par le front |
| Validation       | Schémas Zod partagés : `@eflowproject/shared` (`registerSchema`, `loginSchema`, …), appliqués côté front **et** côté back      |
| Emails           | Normalisés côté serveur : espaces retirés et passage en minuscules (`" Kevin@Mail.COM "` → `"kevin@mail.com"`)                 |
| Dates            | Format ISO 8601 en UTC (`"2026-12-10T14:30:00.000Z"`)                                                                          |

### Objet `User` renvoyé par l'API

```json
{
  "id": "7f3c2a9e-1b4d-4c8e-9f2a-3d5e6b7c8a90",
  "name": "Kevin Martin",
  "username": "kevin_m",
  "email": "kevin@example.com",
  "createdAt": "2026-12-10T14:30:00.000Z"
}
```

Le hash du mot de passe n'est **jamais** renvoyé, dans aucune réponse.

### Format des erreurs (toute l'API)

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Données invalides",
    "fields": {
      "password": ["Le mot de passe doit contenir au moins 12 caracteres"]
    }
  }
}
```

- `code` : identifiant **stable**, à utiliser par le front pour sa logique (ne jamais tester le texte de `message`).
- `message` : texte lisible, affichable tel quel.
- `fields` : présent **uniquement** pour `VALIDATION_ERROR` ; une liste de messages par champ, à afficher sous le champ concerné.

### Codes d'erreur

| HTTP | `code`                     | Quand                                                              |
| ---- | -------------------------- | ------------------------------------------------------------------ |
| 400  | `VALIDATION_ERROR`         | Corps de requête invalide (champ manquant, format incorrect…)      |
| 401  | `UNAUTHENTICATED`          | Pas de session, session expirée ou invalide                        |
| 401  | `INVALID_CREDENTIALS`      | Email ou mot de passe incorrect à la connexion                     |
| 401  | `INVALID_REFRESH_TOKEN`    | Refresh token absent, expiré ou révoqué                            |
| 400  | `INVALID_CURRENT_PASSWORD` | Mot de passe actuel incorrect lors d'un changement de mot de passe |
| 404  | `NOT_FOUND`                | Route inexistante                                                  |
| 409  | `EMAIL_TAKEN`              | Email déjà utilisé par un autre compte                             |
| 409  | `USERNAME_TAKEN`           | Pseudo déjà utilisé par un autre compte                            |
| 429  | `TOO_MANY_REQUESTS`        | Trop de tentatives (voir [Limitation](#limitation-des-tentatives)) |
| 500  | `INTERNAL_ERROR`           | Erreur inattendue côté serveur (aucun détail technique renvoyé)    |

---

## Cookies

| Cookie          | Contenu                                               | Durée      | Attributs                                                            |
| --------------- | ----------------------------------------------------- | ---------- | -------------------------------------------------------------------- |
| `access_token`  | JWT d'accès (contient l'`id` de l'utilisateur)        | 15 minutes | `HttpOnly`, `SameSite=Lax`, `Path=/api`, `Secure` en production      |
| `refresh_token` | Jeton opaque de renouvellement (stocké haché en base) | 7 jours    | `HttpOnly`, `SameSite=Lax`, `Path=/api/auth`, `Secure` en production |

Conséquences pour le front :

- Le front **ne peut pas lire** ces cookies (c'est voulu : protection contre le vol de session par XSS). Le navigateur les envoie automatiquement.
- Pour savoir si l'utilisateur est connecté : appeler `GET /api/auth/me` (200 = connecté, 401 = non connecté).
- En développement, le front appelle l'API via le proxy Vite (`/api` → `http://localhost:3000`) : même origine, donc pas de configuration CORS ni d'option `credentials` particulière.

### Renouvellement de session (côté front)

1. Une requête renvoie `401 UNAUTHENTICATED`.
2. Le front appelle **une seule fois** `POST /api/auth/refresh`.
3. Si `204` : il rejoue la requête initiale.
4. Si `401` : la session est terminée → redirection vers la page de connexion.

---

## Routes

### `POST /api/auth/register` — Créer un compte

Crée le compte **et connecte** l'utilisateur (cookies posés).

**Corps**

```json
{
  "name": "Kevin Martin",
  "username": "kevin_m",
  "email": "kevin@example.com",
  "password": "Kwhbfc6%?dfY"
}
```

| Champ      | Règles (`registerSchema`)                                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `name`     | Obligatoire, 1 à 100 caractères (espaces de début/fin ignorés)                                                                     |
| `username` | Obligatoire, 3 à 30 caractères, `a-z`, `0-9`, `_` et `-` uniquement, normalisé en minuscules (`" Kevin_M "` → `"kevin_m"`), unique |
| `email`    | Obligatoire, format email valide, max 254 caractères                                                                               |
| `password` | 12 à 72 caractères, au moins une lettre, un chiffre et un caractère spécial                                                        |

**Réponses**

| HTTP    | Corps                                                               |
| ------- | ------------------------------------------------------------------- |
| **201** | `{ "user": User }` + cookies `access_token` et `refresh_token`      |
| 400     | `VALIDATION_ERROR` avec `fields`                                    |
| 409     | `EMAIL_TAKEN` — « Un compte existe deja avec cette adresse e-mail » |
| 409     | `USERNAME_TAKEN` — « Ce pseudo est deja utilise »                   |

Si l'email **et** le pseudo sont déjà pris, la réponse est `EMAIL_TAKEN`.

---

### `POST /api/auth/login` — Se connecter

**Corps**

```json
{ "email": "kevin@example.com", "password": "Kwhbfc6%?dfY" }
```

| Champ      | Règles (`loginSchema`)                                                         |
| ---------- | ------------------------------------------------------------------------------ |
| `email`    | Obligatoire, format email valide                                               |
| `password` | Obligatoire, non vide (les règles de complexité ne sont **pas** vérifiées ici) |

**Réponses**

| HTTP    | Corps                                                          |
| ------- | -------------------------------------------------------------- |
| **200** | `{ "user": User }` + cookies `access_token` et `refresh_token` |
| 400     | `VALIDATION_ERROR` avec `fields`                               |
| 401     | `INVALID_CREDENTIALS` — « Email ou mot de passe incorrect »    |
| 429     | `TOO_MANY_REQUESTS` + header `Retry-After` (en secondes)       |

> **Sécurité** : la réponse est **strictement identique** que l'email existe ou non (même code, même message, temps de réponse comparable), pour ne pas permettre de deviner quels emails ont un compte.

---

### `POST /api/auth/refresh` — Renouveler la session

Aucun corps : utilise le cookie `refresh_token`.

Le refresh token utilisé est **révoqué** et remplacé par un nouveau (rotation).

| HTTP    | Corps                                                            |
| ------- | ---------------------------------------------------------------- |
| **204** | Aucun corps + nouveaux cookies `access_token` et `refresh_token` |
| 401     | `INVALID_REFRESH_TOKEN`                                          |

---

### `POST /api/auth/logout` — Se déconnecter

Aucun corps. Révoque le refresh token en base et supprime les deux cookies.

| HTTP    | Corps                                                                      |
| ------- | -------------------------------------------------------------------------- |
| **204** | Aucun corps (réponse identique même si l'utilisateur n'était pas connecté) |

---

### `GET /api/auth/me` — Utilisateur connecté

🔒 Authentification requise.

| HTTP    | Corps              |
| ------- | ------------------ |
| **200** | `{ "user": User }` |
| 401     | `UNAUTHENTICATED`  |

---

### `PATCH /api/auth/me` — Modifier son profil

🔒 Authentification requise.

**Corps** (au moins un champ)

```json
{ "name": "Kevin Martin", "username": "kevin_new" }
```

Mêmes règles que pour l'inscription sur `name`, `username` et `email`.

| HTTP    | Corps                                     |
| ------- | ----------------------------------------- |
| **200** | `{ "user": User }` (données mises à jour) |
| 400     | `VALIDATION_ERROR` avec `fields`          |
| 401     | `UNAUTHENTICATED`                         |
| 409     | `EMAIL_TAKEN`                             |
| 409     | `USERNAME_TAKEN`                          |

---

### `PATCH /api/auth/me/password` — Changer son mot de passe

🔒 Authentification requise.

**Corps**

```json
{ "currentPassword": "Kwhbfc6%?dfY", "newPassword": "N0uveau-mot-de-passe" }
```

`newPassword` suit les mêmes règles que `password` à l'inscription.

Toutes les autres sessions de l'utilisateur sont révoquées (ses refresh tokens sur les autres appareils).

| HTTP    | Corps                                                          |
| ------- | -------------------------------------------------------------- |
| **204** | Aucun corps                                                    |
| 400     | `VALIDATION_ERROR` avec `fields`                               |
| 400     | `INVALID_CURRENT_PASSWORD` — « Mot de passe actuel incorrect » |
| 401     | `UNAUTHENTICATED`                                              |

---

## Limitation des tentatives

| Route                     | Limite                                               | Au-delà                                 |
| ------------------------- | ---------------------------------------------------- | --------------------------------------- |
| `POST /api/auth/login`    | 5 tentatives échouées / 15 min par couple IP + email | `429 TOO_MANY_REQUESTS` + `Retry-After` |
| `POST /api/auth/register` | 10 requêtes / heure par IP                           | `429 TOO_MANY_REQUESTS` + `Retry-After` |

---

## Ordre d'implémentation côté back

1. `POST /register`
2. `POST /login`
3. Middleware `requireAuth` + `GET /me`
4. `POST /refresh` + `POST /logout`
5. `PATCH /me` + `PATCH /me/password`
6. Limitation des tentatives
