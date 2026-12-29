// Core field's own commands, defining a field and filling one, which a
// feat with a field socket offers on its records' pages, each bound to
// the Fields port's pg driver, so a caller never sees the port
// (architecture/package.md, "Ports and drivers, laid out"); and its reads, served only
// behind the read of the records the fields are on.
import type { Deps, Form, FormFields, Slice } from '@cella/org-db'
import * as handlers from '../handlers/field.ts'
import { contract } from './contract.ts'
import { postgres } from '../drivers/pg/fields.ts'
import { parsed, types, type Define, type Fill } from '../../shared/models/field.ts'

export { defined, fields, valued, valuing } from '../drivers/pg/fields.ts'
export { against } from '../drivers/pg/replay.ts'

// Each takes a list of items and answers what applied and what was
// refused (architecture/record-changes.md, "Plural calls"), by the name tools/calls.mjs
// gives its op, and `fill` is `fillValue` by the name a host feat
// serves.
type Asked = { atomic?: boolean }

export const define = (items: Define[], deps: Deps, o: Asked = {}) => handlers.define(items, deps, postgres, o)
export const fillValue = (items: Fill[], deps: Deps, o: Asked = {}) => handlers.fillValue(items, deps, postgres, o)
export const fill = fillValue

// What a field's property on a record's page posts: the field, its type
// and the value typed, read as that type, empty clearing it, on
// `record`, the record's Ref. What does not read as its type is sent as
// typed, for field's guard to refuse in its words. Its fields are
// `filling`, which a host feat's fill action declares.
export const filling = {
  field: { kind: 'text', required: true },
  type: { kind: 'text', required: true, values: types },
  value: { kind: 'text' },
} as const satisfies FormFields

export const filled = (form: Form, record: string): Fill => ({ field: form.get('field'), record, value: parsed(form.get('type'), form.get('value')) })

// Its ops others run: task offers a define and a fill on its pages, and
// their requests only expand (`cella check public`); and its analytical
// contract, its values, which the web shell serves through the port.
export const slice: Slice = { name: 'field', core: true, public: ['field:field:define', 'field:value:fill'], queries: contract }
