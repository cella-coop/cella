import { lazy, icons, collection, dashboard, page, type ViewHandle } from '@cella/org-ui'
import type { Contact } from '../../../shared/models/contact.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'

// Its components, each fetched only by a route that draws it.
const Client = lazy(() => import('../../components/Client.svelte'))
const Archive = lazy(() => import('../../components/Archive.svelte'))

// The feat's client side: the contacts, with a view of the clients among
// them, and a contact's page, which opens on its client role, then its
// notes, its body, the grafts filling its Projects and Invoices tabs,
// Archive its header's write, each write shown at once by its evolve.
const contacts = collection<Contact>('contacts', {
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

// A view of the clients among them: a client is a contact holding the
// role, at any of its stages.
const contactDashboard = dashboard(contacts, [{ id: 'clients', name: 'Clients', where: [{ field: 'client', is: ['lead', 'active', 'inactive'] }] }])

// What it reads, the contact with its body, is untyped, as an App's
// page's is.
const contactPage = page<any>(contacts, {
  eyebrow: 'Contact',
  title: (c: Contact) => c.name,
  subtitle: (c: Contact) => c.id,
  properties: (c: Contact) => [
    { label: 'Client', value: c.client ?? 'no client', kind: 'badge', lead: c.client ? 'client' : undefined },
    { label: 'Kind', value: c.kind, glyph: c.kind === 'person' ? icons.User : icons.Buildings },
    { label: 'Legal form', value: c.form, glyph: icons.Certificate },
    { label: 'Email', value: c.email, glyph: icons.Envelope },
    { label: 'Phone', value: c.phone, glyph: icons.Phone },
    { label: 'Tags', value: c.tags.join(', ') || null, glyph: icons.Tag },
    ...(c.archived ? [{ label: 'Archived', value: 'archived', kind: 'badge' as const }] : []),
  ],
  // A person contact is a core person, whose entry in People holds
  // their name, email and phone.
  related: (c: Contact) => [
    ...(c.parent ? [{ label: c.parent, sub: 'part of', href: `/contacts/${c.parent}` }] : []),
    ...(c.person ? [{ label: c.name, sub: 'person', href: `/people/${c.person}` }] : []),
  ],
  tabs: [
    { id: 'overview', label: 'Overview' },
    { id: 'projects', label: 'Projects' },
    { id: 'invoices', label: 'Invoices' },
  ],
  layout: 'panels',
  body: Body,
  blocks: [Client],
  actions: Archive,
  // Its forms' writes show their result at once, by its own evolve.
  intends: intended,
})

// The feat's client side, by core's specs, which the shell mounts.
export const views: ViewHandle[] = [contacts, contactDashboard, contactPage]
