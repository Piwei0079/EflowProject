// PERF-05 : chargement du kanban d'un projet de 500 taches (pas de pagination : limite connue)
import { check } from 'k6'
import { session, useSession, get, perfProjectId, baseThresholds } from '../lib.js'

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: { ...baseThresholds, 'http_req_duration{name:kanban}': ['p(95)<500'] },
}

export function setup() {
  const token = session()
  return { token, projectId: perfProjectId() }
}

export default function ({ token, projectId }) {
  useSession(token)
  const res = get(`/api/projects/${projectId}/tasks`, 'kanban')
  check(res, { 'kanban : 500 taches': (r) => r.json('tasks').length === 500 })
}
