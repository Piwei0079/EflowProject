// PERF-08 : tableau de bord (4 calculs en parallele sur 500 taches)
import { session, useSession, get, baseThresholds } from '../lib.js'

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: { ...baseThresholds, 'http_req_duration{name:dashboard}': ['p(95)<300'] },
}

export function setup() {
  return { token: session() }
}

export default function ({ token }) {
  useSession(token)
  get('/api/dashboard', 'dashboard')
}
