// The feat's public writes, POST /api/contact/<op> once the server exists,
// its reads, its import of contacts from another tool, and its slice, which the shell mounts.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { archive, update } from './writes.ts'
import { contact, contacts, listing } from '../drivers/pg/contact.ts'
import { stages, type Stage } from '../../shared/models/contact.ts'
import { contacts as imported } from './imports.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { readable } from '../drivers/pg/readable.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'

export { add, archive, erase, saveBody, update } from './writes.ts'
export { contact, contacts } from '../drivers/pg/contact.ts'
export { against } from '../drivers/pg/replay.ts'

// The client role a form names: a stage, or none when it is left empty.
function stage(typed: string): Stage | null {
  if (!typed) {
    return null
  }
  const s = stages.find((x) => x === typed)
  if (!s) {
    throw new Error(`“${typed}” is no stage of the client role: ${stages.join(', ')}, or none`)
  }
  return s
}

// Setting the client role posts its stage: a page's field left empty, or
// a body leaving it out, sets none. Archiving a contact reads no field:
// its record is the contact.
const clientele = { client: { kind: 'text', values: stages } } as const satisfies FormFields
const recorded = {} as const satisfies FormFields

export const slice: Slice = {
  name: 'contact',
  queries: { ...contract, ...queries, readable },
  imports: { contacts: imported },
  collections: {
    contacts: {
      list: listing,
      item: withBody(async (db, id) => (await contact(db, [id]))[0] ?? null),
      index: async (db) => (await contacts(db)).map((c) => ({ id: c.id, title: c.name, sub: c.form ?? c.kind })),
      body: bodyMount,
      actions: {
        ...bodyActions,
        client: plural('contact:contact:update', (form, id) => ({ id: id ?? '', fields: { client: stage(form.get('client')) } }), update, clientele),
        archive: plural('contact:contact:archive', (_form, id) => ({ id: id ?? '' }), archive, recorded),
      },
    },
  },
}
