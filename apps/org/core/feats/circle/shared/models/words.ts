import { money } from '@cella/org-ui/models'
import type { Standing } from './circle.ts'

// A mandate's cap in words, in its currency: a limit a write, a budget a
// period, or none; a public model, so another slice's client says it as
// the circles' pages do.
export const cap = (m: Pick<Standing, 'limit' | 'budget' | 'per' | 'currency'>) =>
  m.limit !== null ? `up to ${money(m.limit, m.currency)} a write` : m.budget !== null ? `within ${money(m.budget, m.currency)} a ${m.per}` : 'uncapped'

// What a mandate covers in words, a circle by its name where it is read:
// the whole coop, its own circle, the record its tenure is held for, its
// holder's own records, or a circle; a public model, as its cap is.
export const covers = (m: Pick<Standing, 'scope'> & { scopeName?: string | null }) =>
  m.scope === null ? 'the whole coop' : m.scope === 'own' ? 'its own circle' : m.scope === 'held' ? 'the record its tenure is held for' : m.scope === 'holder' ? "its holder's own records" : (m.scopeName ?? m.scope)
