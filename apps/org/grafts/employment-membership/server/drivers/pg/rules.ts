import type { Columns, Guard } from '@cella/org-db'
import type { Opening, Serving } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in employment-membership's guards
// (`server/drivers/pg/001-employment-membership.sql`): the payload as `p`, the worker
// as `w`, the member as `m`, the candidacy as `c`, and the notary's actor
// and verdict date.
const served: Columns<Serving> = {
  worker: { sql: 'w.address' },
  start: { sql: 'w.start', type: 'date' },
  until: { sql: 'w.until', type: 'date' },
  joins: { sql: '(w.start + interval \'1 year\')::date', type: 'date' },
  yearAgo: { sql: 'cella.verdict_date() - interval \'1 year\'', notNull: true, type: 'date' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const opened: Columns<Opening> = {
  worker: { sql: 'p.worker' },
  employee: { sql: 'w.address' },
  start: { sql: 'w.start' },
  status: { sql: 'm.status' },
  applied: { sql: 'm.applied' },
  candidacy: { sql: 'c.worker' },
  opened: { sql: 'c.opened' },
  from: { sql: 'c."from"' },
  to: { sql: 'c."to"' },
  shares: { sql: 'c.shares' },
  askedFrom: { sql: 'p."from"' },
  askedTo: { sql: 'p."to"' },
  asked: { sql: 'p.shares' },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
  eve: { sql: 'cella.verdict_date() - 1', notNull: true, type: 'date' },
}

// Every guard employment-membership registers, each from its rules.
export const guards = [
  { fn: 'employment_membership.serves', on: ['membership:member:apply'], columns: served } satisfies Guard<Serving>,
  { fn: 'employment_membership.opens', on: ['employment-membership:candidacy:open'], columns: opened } satisfies Guard<Opening>,
]
