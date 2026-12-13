import type { Columns, Guard } from '@cella/org-db'
import type { Defining, Filling } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in `field.defines`
// (`server/drivers/pg/001-field.sql`): the payload, the field socket its kind plugs as
// `s`, and the field the write made as `f`.
const defining: Columns<Defining> = {
  circle: { sql: 'nullif(payload ->> \'circle\', \'\')' },
  socket: { sql: 's.kind' },
  type: { sql: 'payload ->> \'type\'' },
  made: { sql: 'f.id' },
}

// Where `field.fills` (`server/drivers/pg/002-fill.sql`) reads the field socket the
// record's kind plugs, `p`.
const filling: Columns<Filling> = {
  socket: { sql: 'p.kind' },
}

// Every guard field registers: its two, from rules.
export const guards = [
  { fn: 'field.defines', on: ['field:field:define'], columns: defining } satisfies Guard<Defining>,
  { fn: 'field.fills', on: ['field:value:fill'], columns: filling } satisfies Guard<Filling>,
]
