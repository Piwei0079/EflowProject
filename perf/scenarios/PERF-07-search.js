// PERF-07 : recherche par mot-cle dans le titre (ILIKE, sans index plein texte)
import { check } from 'k6'
import { session, useSession, get, baseThresholds } from '../lib.js'

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: { ...baseThresholds, 'http_req_duration{name:search}': ['p(95)<300'] },
}

export function setup() {
  return { token: session() }
}

export default function ({ token }) {
  useSession(token)
  const res = get('/api/tasks?q=maquette', 'search')
  check(res, { 'search : 50 resultats': (r) => r.json('tasks').length === 50 })
}
