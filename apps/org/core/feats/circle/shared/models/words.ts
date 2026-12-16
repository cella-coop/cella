import { money } from '@cella/org-ui/models'
import type { Standing } from './circle.ts'

// A mandate's cap in words, in its currency: a limit a write, a budget a
// period, or none; a public model, so another slice's client says it as
// the circles' pages do.
export const cap = (m: Pick<Standing, 'limit' | 'budget' | 'per' | 'currency'>) =>
  m.limit !== null ? `up to ${money(m.limit, m.currency)} a write` : m.budget !== null ? `within ${money(m.budget, m.currency)} a ${m.per}` : 'uncapped'
