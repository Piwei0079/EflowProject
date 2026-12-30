// PERF-09 : cycle d'ecriture complet (creer, deplacer dans le kanban, supprimer)
import { session, useSession, send, perfProjectId, baseThresholds } from '../lib.js'

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    ...baseThresholds,
    'http_req_duration{name:create}': ['p(95)<300'],
    'http_req_duration{name:update}': ['p(95)<300'],
    'http_req_duration{name:delete}': ['p(95)<300'],
  },
}

export function setup() {
  const token = session()
  return { token, projectId: perfProjectId() }
}

export default function ({ token, projectId }) {
  useSession(token)
  const base = `/api/projects/${projectId}/tasks`
  const created = send(
    'POST',
    base,
    { title: `k6 ${__VU}-${__ITER}`, priority: 'HIGH' },
    'create',
    201,
  )
  if (created.status !== 201) return
  const id = created.json('task.id')
  send('PATCH', `${base}/${id}`, { status: 'IN_PROGRESS' }, 'update', 200)
  // La tache est supprimee : la base retrouve ses 500 taches a la fin du test
  send('DELETE', `${base}/${id}`, null, 'delete', 204)
}
