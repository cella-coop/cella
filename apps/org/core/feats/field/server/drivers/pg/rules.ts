import type { Columns, Guard } from '@cella/org-db'
import type { Defining, Filling } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in `field.defines`
// (`server/drivers/pg/001-field.sql`): the payload, its kind as `p`, the
// field socket its kind plugs as `s`, and the field the write made as `f`.
const defining: Columns<Defining> = {
  circle: { sql: 'nullif(payload ->> \'circle\', \'\')' },
  kind: { sql: 'p.kind' },
  socket: { sql: 's.kind' },
  types: { sql: 'array_to_string(s.types, \', \')' },
  type: { sql: 'payload ->> \'type\'' },
  made: { sql: 'f.id' },
}

// Where `field.fills` (`server/drivers/pg/002-fill.sql`) reads the field socket the
// record's kind plugs, `p`, the fill the write made, `v`, and its field, `f`.
const filling: Columns<Filling> = {
  socket: { sql: 'p.kind' },
  field: { sql: 'v.field' },
  kind: { sql: 'split_part(v.record, \'/\', 1)' },
  circle: { sql: 'v.circle' },
  type: { sql: 'f.type' },
}

// Every guard field registers: its two, from rules.
export const guards = [
  { fn: 'field.defines', on: ['field:field:define'], columns: defining } satisfies Guard<Defining>,
  { fn: 'field.fills', on: ['field:value:fill'], columns: filling } satisfies Guard<Filling>,
]
