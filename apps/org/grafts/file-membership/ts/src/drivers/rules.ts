import type { Columns, Guard } from '@cella/org-db'
import type { Filing } from '../models/rules.ts'

// Where each field a rule reads sits in file-membership's guard
// (`sql/001-file-membership.sql`): the member as `m`, the file on their
// record as `r`, and the notary's actor. A status is never null once the
// member is there, which the first rule holds, and compares with `=`.
const columns: Columns<Filing> = {
  member: { sql: 'm.address' },
  status: { sql: 'm.status', notNull: true },
  filed: { sql: 'r.file' },
  actor: { sql: 'cella.actor()' },
}

// Every guard file-membership registers: its one, from rules.
export const guards: Guard<Filing>[] = [{ fn: 'file_membership.files', on: ['file-membership:member:attach'], columns }]
