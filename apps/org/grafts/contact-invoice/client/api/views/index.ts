import { mounted, extend, amountsIn, figuresIn, perCurrency, type App } from '@cella/org-ui'
import type { Bill, Billed, Owing } from '../../../shared/models/billing.ts'
import { contacts, contactsTabs } from '@cella/org-contact/bindings'
import { invoices } from '@cella/org-invoice/bindings'

// The graft's client side: the contact an invoice bills and the popover that
// links it, and what a contact owes and, in its Invoices tab, the
// invoices that bill it, the invoices collection scoped to the contact.
export const app: App = mounted('contact-invoice', [], [
  extend(invoices, {
    columns: [
      { key: 'contact', label: 'Client', role: 'hidden', record: contacts.name, value: (r: { contact?: string }) => r.contact },
      { key: 'contact_id', label: 'Client id', kind: 'mono', role: 'hidden', of: contacts.name, value: (r: { contact_id?: string }) => r.contact_id },
    ],
    page: {
      properties: (b: Billed) => [
        {
          label: 'Client',
          // A contact its reader cannot read: Restricted, linking nowhere.
          value: b.contact ? (b.contact.name ?? 'Restricted') : null,
          href: b.contact?.id ? `/contacts/${b.contact.id}` : undefined,
          lead: 'bills',
          edit: { kind: 'pick' as const, write: 'link', field: 'contact', current: b.contact?.id ?? '', options: b.contacts.map((c) => ({ value: c.id, label: c.name })) },
        },
      ],
      related: (b: Billed) =>
        !b.contact ? [] : b.contact.id && b.contact.name !== null ? [{ label: b.contact.name, sub: 'client', href: `/contacts/${b.contact.id}` }] : [{ label: 'Restricted', sub: 'client' }],
    },
  }),
  extend(contacts, {
    columns: [
      // Each currency it is billed in, its own amount: no sum of unlike ones.
      { key: 'owed', label: 'Owes', role: 'meta', value: (r: Partial<Owing>) => amountsIn(r.owed) },
      { key: 'credit', label: 'Credit', role: 'hidden', value: (r: Partial<Owing>) => amountsIn(r.credit) },
    ],
    page: {
      // What it owes, while it owes anything, of the invoices its reader
      // reads.
      figures: (b: Bill[]) => {
        const read = b.filter((x): x is Bill & { currency: string; owed: number } => x.currency !== null && x.owed !== null)
        return figuresIn('Owes', perCurrency(read, (x) => x.currency, (x) => x.owed).filter((s) => s.amount !== 0))
      },
      // An invoice billing it that its reader cannot read, as a Ref they
      // cannot read shows: Restricted, an invoice, linking nowhere.
      related: (b: Bill[]) => b.filter((x) => x.id === null).map(() => ({ label: 'Restricted', sub: 'invoice' })),
      scoped: [{ tab: contactsTabs.invoices, collection: invoices }],
    },
  }),
])
