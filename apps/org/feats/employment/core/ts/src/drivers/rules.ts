import type { Columns, Guard } from '@cella/org-db'
import type { Hiring } from '../models/rules.ts'

// Where each field a rule reads sits in `employment.hires`
// (`core/sql/001-employment.sql`): the worker as `w`, the payload as `p`,
// and the notary's verdict date.
const columns: Columns<Hiring> = {
  address: { sql: 'w.address' },
  hired: { sql: 'w.hired' },
  contract: { sql: 'w.contract' },
  start: { sql: 'w.start' },
  until: { sql: 'w.until' },
  minutes: { sql: 'w.minutes' },
  namedContract: { sql: 'p.contract' },
  namedStart: { sql: 'p.start' },
  namedUntil: { sql: 'p.until' },
  namedMinutes: { sql: 'p.minutes' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard employment registers: its hire's from rules, and the
// device the hire carries, SQL's alone.
export const guards = [
  { fn: 'employment.hires', on: ['employment:worker:hire'], columns } satisfies Guard<Hiring>,
  {
    fn: 'employment.carries',
    sqlOnly: 'it judges hire beside employment.hires, whose rules judge it, and a command\'s rules are one guard\'s WHENs; the device it enrolled is core person\'s record',
  } satisfies Guard,
]
