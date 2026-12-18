import type { Columns, Guard } from '@cella/org-db'
import type { Adopting, Approving } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in motion-returns' guards (`server/drivers/pg/`):
// the payload as `p`, the cited motion as `d`, the policy the payload
// names as `r` and the action that adopted it as `m`; the motion, the
// distribution and the policy as the payload names them, for the words. The motion's id,
// never null once the rule before holds it, still compares as one that
// may be: a policy no motion adopted names none.
const approving: Columns<Approving> = {
  cited: { sql: 'p.motion' },
  id: { sql: 'd.id' },
  distribution: { sql: 'p.distribution' },
}

const adopting: Columns<Adopting> = {
  cited: { sql: 'p.motion' },
  id: { sql: 'd.id' },
  policy: { sql: 'p.policy' },
  motion: { sql: 'r.motion' },
  kind: { sql: 'r.kind' },
  action: { sql: 'm.kind' },
}

// Every guard motion-returns registers: its two from rules, and its two
// on a proposal, SQL's alone.
export const guards = [
  { fn: 'motion_returns.approves', on: ['returns:distribution:approve', 'returns:distribution:distribute', 'returns:part:employ'], columns: approving } satisfies Guard<Approving>,
  { fn: 'motion_returns.adopts', on: ['returns:terms:adopt'], columns: adopting } satisfies Guard<Adopting>,
  { fn: 'motion_returns.asks', sqlOnly: 'several records: each rule the motion would adopt marking returns values, against the latest terms, and each policy it would end, against the terms' },
  { fn: 'motion_returns.asks_to_approve', sqlOnly: 'several records: each action of the motion to approve a distribution, against the drafts' },
]
