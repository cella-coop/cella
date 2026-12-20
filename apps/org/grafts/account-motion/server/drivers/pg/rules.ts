import type { Columns, Guard } from '@cella/org-db'
import type { Citing } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in account-motion's guards
// (`server/drivers/pg/`): the payload as `p`, the motion it cites as `d`.
const cited: Columns<Citing> = {
  cited: { sql: 'p.motion' },
  motion: { sql: 'd.id' },
}

// Every guard account-motion registers: those on a write citing a motion
// from rules, and those on what a motion asks, SQL's alone.
export const guards = [
  { fn: 'account_motion.asks', sqlOnly: 'several records: the rules and ends the motion asks, against the capital\'s latest terms; no SELECT CASE' } satisfies Guard,
  { fn: 'account_motion.subscribes', sqlOnly: 'several records: each admission the motion asks, against the capital\'s terms on the verdict date; no SELECT CASE' } satisfies Guard,
  { fn: 'account_motion.adopts', on: ['account:terms:adopt'], columns: cited } satisfies Guard<Citing>,
  { fn: 'account_motion.admits', on: ['account:capital:subscribe'], columns: cited } satisfies Guard<Citing>,
  { fn: 'account_motion.excludes', on: ['account:capital:withdraw', 'account:account:freeze'], columns: cited } satisfies Guard<Citing>,
]
