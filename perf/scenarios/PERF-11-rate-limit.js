// PERF-11 : attaque par force brute sur la connexion. Apres 5 echecs, le limiteur
// doit repondre 429 tout de suite, sans payer le cout de bcrypt.
import http from 'k6/http'
import { check } from 'k6'
import { BASE_URL } from '../lib.js'

export const options = {
  vus: 10,
  duration: '15s',
  thresholds: {
    checks: ['rate>0.99'],
    'http_req_duration{status:429}': ['p(95)<100'],
    // Presque toutes les tentatives sont bloquees (seules les 5 premieres passent jusqu'a bcrypt)
    'http_reqs{status:401}': ['count<=5'],
  },
}

// Email inexistant : le test ne bloque aucun vrai compte
const body = JSON.stringify({ email: 'attaquant@example.com', password: 'Mauvais-mot-2027!' })

export default function () {
  const res = http.post(`${BASE_URL}/api/auth/login`, body, {
    headers: { 'Content-Type': 'application/json' },
    // 401 et 429 sont les reponses attendues ici, pas des erreurs
    responseCallback: http.expectedStatuses(401, 429),
  })
  check(res, { 'refuse (401 ou 429)': (r) => r.status === 401 || r.status === 429 })
}
