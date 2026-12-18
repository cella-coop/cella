import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Judged } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in `import.records`
// (`server/drivers/pg/001-import.sql`): the run as `r`, the payload as `x`, and
// the notary's actor and verdict date.
const columns: Columns<Judged> = {
  named: { sql: 'x.run' },
  id: { sql: 'r.id' },
  actor: { sql: 'r.actor' },
  day: { sql: 'r.day' },
  kind: { sql: 'r.kind' },
  dry: { sql: 'r.dry' },
  settled: { sql: 'r.settled' },
  refused: { sql: 'r.refused' },
  namedKind: { sql: 'x.kind' },
  namedDry: { sql: 'x.dry' },
  namedSettled: { sql: 'x.settled' },
  namedRefused: { sql: 'x.refused' },
  writer: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard import registers: its record's from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards: Guard<Judged>[] = [{ fn: 'import.records', on: ['import:run:record'], columns }, ...bodyGuards('import')]
