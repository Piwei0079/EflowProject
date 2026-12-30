// PERF-03 : lecture du profil (verification du JWT + une requete)
import { session, useSession, get, baseThresholds } from '../lib.js'

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: { ...baseThresholds, 'http_req_duration{name:me}': ['p(95)<150'] },
}

export function setup() {
  return { token: session() }
}

export default function ({ token }) {
  useSession(token)
  get('/api/auth/me', 'me')
}
