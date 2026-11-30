// Core field's own command, defining a field, which a feat with a field
// socket offers on its records' pages; the write a feat's command calls
// inside its own transaction to fill one; and its one read, served only
// behind the read of the record the fields are on.
import type { Slice } from '@cella/org-db'

export { define, fields, filling } from '../handlers/field.ts'

// Its one op others run: task offers a define on its pages (`cella check
// public`).
export const slice: Slice = { name: 'field', public: ['field:field:define'] }
