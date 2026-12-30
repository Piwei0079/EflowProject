// PERF-06 : filtres combines sur toutes mes taches
import { session, useSession, get, isoDay, baseThresholds } from '../lib.js'

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: { ...baseThresholds, 'http_req_duration{name:filters}': ['p(95)<300'] },
}

const query = `status=TODO&priority=HIGH&assigneeId=me&dueAfter=${isoDay(-30)}&dueBefore=${isoDay(30)}`

export function setup() {
  return { token: session() }
}

export default function ({ token }) {
  useSession(token)
  get(`/api/tasks?${query}`, 'filters')
}
