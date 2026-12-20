// The graft's writes, POST /api/contact-project/<op> once the server
// exists, its reads, and its slice, which the shell mounts.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { linkProject } from './writes.ts'
import { contactOf, commissioned, commissioner } from '../drivers/pg/commission.ts'
import { contract } from './contract.ts'

export { linkProject } from './writes.ts'
export { contactOf, commissioned, commissioner } from '../drivers/pg/commission.ts'
export { against } from '../drivers/pg/replay.ts'

// Linking a project posts the contact it is for.
const linked = { contact: { kind: 'text', required: true } } as const satisfies FormFields

// Whom a project is for, and linking it; the projects a contact
// commissioned.
export const slice: Slice = {
  name: 'contact-project',
  queries: contract,
  extends: {
    projects: {
      list: contactOf,
      item: async (db, id) => (await commissioner(db, [id]))[0],
      actions: {
        link: plural('contact-project:project:link', (form, id) => ({ project: id ?? '', contact: form.get('contact') }), linkProject, linked),
      },
    },
    contacts: {
      item: async (db, id) => (await commissioned(db, [id]))[0],
    },
  },
}
