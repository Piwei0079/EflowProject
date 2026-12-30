import http from 'k6/http'
import { check, fail } from 'k6'

// Cible : le back lance en local (npm run dev:back), base remplie avec npm run db:seed
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000'
// Mot de passe des comptes de demonstration du seed (pas un secret, documente dans le README)
const PASSWORD = 'Demo-TaskFlow-2027!'
const JSON_PARAMS = { headers: { 'Content-Type': 'application/json' } }

// Seuils communs : moins de 1 % d'erreurs et 99 % des verifications reussies
export const baseThresholds = {
  http_req_failed: ['rate<0.01'],
  checks: ['rate>0.99'],
}

export function login(username = 'perf') {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: `${username}@example.com`, password: PASSWORD }),
    { ...JSON_PARAMS, tags: { name: 'login' } },
  )
  if (res.status !== 200) fail(`connexion impossible (${res.status}) : le seed a-t-il ete lance ?`)
  return res
}

// Une seule connexion par test, dans setup() : 20 connexions simultanees au meme compte
// seraient bloquees par le limiteur (429), et le cout de bcrypt est mesure a part (PERF-02)
export function session(username = 'perf') {
  return login(username).cookies.access_token[0].value
}

// Chaque utilisateur virtuel reprend la session ouverte dans setup().
// k6 vide les cookies a chaque iteration : on remet le cookie a chaque fois (operation locale, gratuite)
export function useSession(token) {
  http.cookieJar().set(`${BASE_URL}/api`, 'access_token', token)
}

export function get(path, name) {
  const res = http.get(`${BASE_URL}${path}`, { tags: { name } })
  check(res, { [`${name} : statut 200`]: (r) => r.status === 200 })
  return res
}

export function send(method, path, body, name, expected) {
  const res = http.request(method, `${BASE_URL}${path}`, body && JSON.stringify(body), {
    ...JSON_PARAMS,
    tags: { name },
  })
  check(res, { [`${name} : statut ${expected}`]: (r) => r.status === expected })
  return res
}

// Utilise dans setup(), apres session('perf') : id du projet de 500 taches cree par le seed
export function perfProjectId() {
  const projects = get('/api/projects', 'projects').json('projects')
  const project = projects.find((p) => p.name === 'Projet perf')
  if (!project) fail('Projet perf introuvable : lancer npm run db:seed')
  return project.id
}

export const isoDay = (offset) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
