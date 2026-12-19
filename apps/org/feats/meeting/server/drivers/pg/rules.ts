import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Settling } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in meeting's guards
// (`server/drivers/pg/001-meeting.sql`): the payload as `w`, the meeting
// as `m`, and the notary's verdict date. A column never null once the
// meeting exists, which the first rule holds, compares with `=`.
const columns: Columns<Settling> = {
  named: { sql: 'w.id' },
  id: { sql: 'm.id' },
  status: { sql: 'm.status', notNull: true },
  settled: { sql: 'm.settled' },
  day: { sql: 'm.at::date', notNull: true, type: 'date' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard meeting registers: its two from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards: Guard<Settling>[] = [
  { fn: 'meeting.holds', on: ['meeting:meeting:hold'], columns },
  { fn: 'meeting.cancels', on: ['meeting:meeting:cancel'], columns },
  ...bodyGuards('meeting'),
]
