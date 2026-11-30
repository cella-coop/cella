import type { Columns, Guard } from '@cella/org-db'
import { attaches, carries, hires, type Attaching, type Carrying, type Hiring } from '../../../shared/models/rules.ts'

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

// Where `employment.carries` (`core/sql/004-device.sql`) reads the key:
// the payload, `p`.
const carrying: Columns<Carrying> = {
  key: { sql: 'p.key' },
}

// Where `employment.attaches` (`core/sql/007-attach.sql`) reads the
// worker, `w`, and the attachment, `a`.
const attaching: Columns<Attaching> = {
  worker: { sql: 'w.address' },
  attached: { sql: 'a.id' },
}

// Every guard employment registers, each from rules: `hires` and
// `carries`, both on a hire, each naming its own.
export const guards = [
  { fn: 'employment.hires', on: ['employment:worker:hire'], columns, rules: hires } satisfies Guard<Hiring>,
  { fn: 'employment.carries', on: ['employment:worker:hire'], columns: carrying, rules: carries } satisfies Guard<Carrying>,
  { fn: 'employment.attaches', on: ['employment:worker:attach'], columns: attaching, rules: attaches } satisfies Guard<Attaching>,
]
