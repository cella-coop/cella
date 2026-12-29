import { icons, collection, tabs } from '@cella/org-ui'
import type { Contact } from '../../shared/models/contact.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

// The feat's client side: the contacts, with a view of the clients among
// them, and a contact's page, which opens on its client role, then its
// notes, its body, the grafts filling its Projects and Invoices tabs,
// Archive its header's write, each write shown at once by its evolve.
export const contacts = collection<Contact>('contacts', {
  title: 'Contacts',
  icon: icons.Buildings,
  columns: [
    { key: 'name', label: 'Contact', kind: 'title', role: 'title', value: (c: Contact) => c.name },
    { key: 'form', label: 'Form', role: 'sub', value: (c: Contact) => c.form ?? c.kind },
    { key: 'client', label: 'Client', kind: 'badge', role: 'meta', value: (c: Contact) => c.client },
  ],
  // Grouped by the client's stage, contacts that are no client
  // after them, by name.
  look: { by: 'client', sort: { field: 'name', dir: 'asc' }, lanes: { client: ['lead', 'active', 'inactive'] } },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const contactsTabs = tabs({ overview: 'Overview', projects: 'Projects', invoices: 'Invoices' })
