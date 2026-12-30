// PERF-04 : liste de mes projets (avec compteurs de taches par statut)
import { session, useSession, get, baseThresholds } from '../lib.js'

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: { ...baseThresholds, 'http_req_duration{name:projects}': ['p(95)<200'] },
}

export function setup() {
  return { token: session('alice') }
}

export default function ({ token }) {
  useSession(token)
  get('/api/projects', 'projects')
}
