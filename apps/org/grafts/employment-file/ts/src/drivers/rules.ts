import type { Columns, Guard } from '@cella/org-db'
import type { Filing } from '../models/rules.ts'

// Where each field a rule reads sits in employment-file's guard
// (`sql/001-employment-file.sql`): the worker as `w`, the file on their
// record as `r`.
const columns: Columns<Filing> = {
  worker: { sql: 'w.address' },
  filed: { sql: 'r.file' },
}

// Every guard employment-file registers: its one, from rules.
export const guards: Guard<Filing>[] = [{ fn: 'employment_file.files', on: ['employment-file:worker:attach'], columns }]
