import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Storing } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in `file.uploads`
// (`server/drivers/pg/001-file.sql`): the file as `f`, its blob as `b`, what the
// write names as `x`, and the notary's actor and verdict date.
const columns: Columns<Storing> = {
  named: { sql: 'x.id' },
  id: { sql: 'f.id' },
  uploader: { sql: 'b.uploader' },
  uploaded: { sql: 'b.uploaded' },
  class: { sql: 'f.class' },
  subject: { sql: 'f.subject' },
  bytes: { sql: 'b.bytes' },
  namedClass: { sql: 'x.class' },
  namedSubject: { sql: 'x.subject' },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard file registers: its upload's from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards: Guard<Storing>[] = [{ fn: 'file.uploads', on: ['file:file:upload'], columns }, ...bodyGuards('file')]
