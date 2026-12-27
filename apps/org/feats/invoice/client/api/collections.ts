import { lazy, icons, collection, tabs } from '@cella/org-ui'
import { standingTone, type Listed } from '../../shared/models/invoice.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

// Its components, each fetched only by a route that draws it.
const Issue = lazy(() => import('../components/Issue.svelte'))

// The feat's client side: the invoices, a new invoice, and an invoice's
// page, which opens on its panels: its lines and totals, then its
// payments and standing, then its notes; its postings in a tab.
export const invoices = collection('invoices', {
  title: 'Invoices',
  icon: icons.Receipt,
  create: Issue,
  columns: [
    { key: 'id', label: 'Invoice', kind: 'title', role: 'title', value: (i: Listed) => i.id },
    { key: 'bill_to', label: 'Bills', role: 'sub', value: (i: Listed) => i.bill_to },
    { key: 'label', label: 'Label', role: 'sub', value: (i: Listed) => i.label },
    { key: 'issued', label: 'Issued', kind: 'date', role: 'hidden', value: (i: Listed) => i.issued },
    { key: 'total', label: 'Total', kind: 'money', role: 'hidden', currency: (i: Listed) => i.currency, value: (i: Listed) => i.total },
    { key: 'owed', label: 'Owed', kind: 'money', role: 'meta', currency: (i: Listed) => i.currency, value: (i: Listed) => i.owed },
    { key: 'due', label: 'Due', kind: 'date', role: 'meta', value: (i: Listed) => i.due },
    { key: 'state', label: 'Standing', kind: 'badge', role: 'meta', value: (i: Listed) => i.state, tone: (i: Listed) => standingTone[i.state] },
    { key: 'circle', label: 'Circle', kind: 'circle', role: 'hidden', value: (i: Listed & { circle?: string }) => i.circle },
  ],
  // Grouped by standing, overdue first, what someone acts on; the
  // soonest due first. Its calendar places each on the day it is due.
  look: { by: 'state', sort: { field: 'due', dir: 'asc' }, on: 'due', lanes: { state: ['overdue', 'partial', 'unpaid', 'paid', 'overpaid', 'voided'] } },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const invoicesTabs = tabs({ overview: 'Overview', postings: 'Postings' })
