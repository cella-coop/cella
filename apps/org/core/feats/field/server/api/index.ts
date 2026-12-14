// Core field's own commands, defining a field and filling one, which a
// feat with a field socket offers on its records' pages, each bound to
// the Fields port's pg driver, so a caller never sees the port
// (architecture.md, "Ports and drivers"); and its one read, served only
// behind the read of the record the fields are on.
import type { Deps, Form, Slice } from '@cella/org-db'
import * as handlers from '../handlers/field.ts'
import { postgres } from '../drivers/pg/fields.ts'
import { parsed, type Define, type Fill } from '../../shared/models/field.ts'

export { fields } from '../drivers/pg/fields.ts'

export const define = (input: Define, deps: Deps) => handlers.define(input, deps, postgres)
export const fill = (input: Fill, deps: Deps) => handlers.fill(input, deps, postgres)

// What a field's property on a record's page posts: the field, its type
// and the value typed, read as that type, empty clearing it, on
// `record`, the record's Ref. What does not read as its type is sent as
// typed, for field's guard to refuse in its words.
export const filled = (form: Form, record: string): Fill => ({ field: form.get('field'), record, value: parsed(form.get('type'), form.get('value')) })

// Its ops others run: task offers a define and a fill on its pages, and
// their requests only expand (`cella check public`).
export const slice: Slice = { name: 'field', public: ['field:field:define', 'field:value:fill'] }
