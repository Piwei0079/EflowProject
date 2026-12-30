// PERF-01 : temps de reference du serveur (route sans authentification, une requete SQL)
import { get, baseThresholds } from '../lib.js'

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: { ...baseThresholds, 'http_req_duration{name:health}': ['p(95)<100'] },
}

export default function () {
  get('/api/health', 'health')
}
