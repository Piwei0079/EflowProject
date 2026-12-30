// PERF-02 : connexion sous charge. bcrypt (12 tours) est volontairement lent : c'est le cout de la securite
import { login, baseThresholds } from '../lib.js'

export const options = {
  vus: 5,
  duration: '30s',
  thresholds: { ...baseThresholds, 'http_req_duration{name:login}': ['p(95)<1500'] },
}

export default function () {
  login('perf')
}
