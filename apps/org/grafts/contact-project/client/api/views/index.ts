import type { App } from '@cella/org-ui'
import type { Commissioned, For } from '../../../shared/models/commission.ts'
import { extend, mounted } from '@cella/org-ui'
import { contacts, contactsTabs } from '@cella/org-contact/bindings'
import { projects } from '@cella/org-project/bindings'

// The graft's client side: whom a project is for and the popover that links
// it, on its Client property, and the projects a contact commissioned, in
// its Projects tab, the projects collection scoped to the contact, one its
// reader cannot read drawn in its Related as Restricted.
export const app: App = mounted('contact-project', [], [
  extend(projects, {
    columns: [
      { key: 'contact', label: 'Client', role: 'sub', record: contacts.name, value: (r: { contact?: string }) => r.contact },
      { key: 'contact_id', label: 'Client id', kind: 'mono', role: 'hidden', of: contacts.name, value: (r: { contact_id?: string }) => r.contact_id },
    ],
    page: {
      properties: (f: For) => [
        {
          label: 'Client',
          // A contact its reader cannot read: Restricted, linking nowhere.
          value: f.contact ? (f.contact.name ?? 'Restricted') : null,
          href: f.contact?.id ? `/contacts/${f.contact.id}` : undefined,
          lead: 'for',
          edit: { kind: 'pick' as const, write: 'link', field: 'contact', current: f.contact?.id ?? '', options: f.contacts.map((c) => ({ value: c.id, label: c.name })) },
        },
      ],
      related: (f: For) =>
        !f.contact ? [] : f.contact.id && f.contact.name !== null ? [{ label: f.contact.name, sub: 'client', href: `/contacts/${f.contact.id}` }] : [{ label: 'Restricted', sub: 'client' }],
    },
  }),
  extend(contacts, {
    // Its projects are its Projects tab, counted in the drawer's Related;
    // a project it commissioned that its reader cannot read, as a Ref they
    // cannot read shows: Restricted, a project, linking nowhere.
    page: {
      related: (c: Commissioned[]) => c.filter((x) => x.id === null).map(() => ({ label: 'Restricted', sub: 'project' })),
      scoped: [{ tab: contactsTabs.projects, collection: projects }],
    },
  }),
])
