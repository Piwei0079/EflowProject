// PERF-10 : montee en charge progressive jusqu'a 50 utilisateurs, parcours realiste
import { group, sleep } from 'k6'
import { session, useSession, get, perfProjectId, baseThresholds } from '../lib.js'

export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    ...baseThresholds,
    // Toutes les requetes sauf la connexion (bcrypt, mesuree a part dans PERF-02)
    'http_req_duration{group:::parcours}': ['p(95)<800'],
  },
}

export function setup() {
  const token = session()
  return { token, projectId: perfProjectId() }
}

export default function ({ token, projectId }) {
  useSession(token)
  group('parcours', () => {
    get('/api/dashboard', 'dashboard')
    get('/api/projects', 'projects')
    get(`/api/projects/${projectId}/tasks`, 'kanban')
    get('/api/tasks?status=TODO&assigneeId=me', 'filters')
  })
  // Temps de reflexion d'un vrai utilisateur entre deux pages
  sleep(1)
}
