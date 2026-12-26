import type { Columns, Guard } from '@cella/org-db'
import { carries, ends, hires, type Carrying, type Ending, type Hiring } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in `employment.hires`
// (`server/drivers/pg/001-employment.sql`): the worker as `w`, the payload as `p`,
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
  working: { sql: 'p.working' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Where `employment.carries` (`server/drivers/pg/004-device.sql`) reads the key:
// the payload, `p`, and the device it names by the key's first 16 digits.
const carrying: Columns<Carrying> = {
  key: { sql: 'p.key' },
  device: { sql: 'left(p.key, 16)' },
}

// Where `employment.ends` (`server/drivers/pg/010-leaving.sql`) reads each
// field: the worker as `w`, as the leaving leaves them, the payload as `p`,
// and the notary's verdict date.
const ending: Columns<Ending> = {
  address: { sql: 'w.address' },
  hired: { sql: 'w.hired', type: 'date' },
  until: { sql: 'w.until', type: 'date' },
  namedUntil: { sql: 'p.until', type: 'date' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard employment registers, each from rules: `hires` and
// `carries`, both on a hire, each naming its own, and `ends`, on a
// leaving.
export const guards = [
  { fn: 'employment.hires', on: ['employment:worker:hire'], columns, rules: hires } satisfies Guard<Hiring>,
  { fn: 'employment.carries', on: ['employment:worker:hire'], columns: carrying, rules: carries } satisfies Guard<Carrying>,
  { fn: 'employment.ends', on: ['employment:worker:end'], columns: ending, rules: ends } satisfies Guard<Ending>,
]
