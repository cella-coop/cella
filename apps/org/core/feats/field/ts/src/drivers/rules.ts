import type { Columns, Guard } from '@cella/org-db'
import type { Defining } from '../models/rules.ts'

// Where each field a rule reads sits in `field.defines`
// (`sql/001-field.sql`): the payload, and the field the write made as `f`.
const defining: Columns<Defining> = {
  circle: { sql: 'nullif(payload ->> \'circle\', \'\')' },
  type: { sql: 'payload ->> \'type\'' },
  made: { sql: 'f.id' },
}

// Every guard field registers: its one, from rules.
export const guards = [{ fn: 'field.defines', on: ['field:field:define'], columns: defining } satisfies Guard<Defining>]
