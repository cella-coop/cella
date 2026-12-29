import { lazy, icons, collection, tabs } from '@cella/org-ui'
import { categories, overdue, type Listed } from '../../shared/models/bill.ts'
import { status } from '../../shared/models/status.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

const Record = lazy(() => import('../components/Record.svelte'))

export const category = (b: Listed) => categories.find((c) => c.code === b.category)?.label ?? b.category

// The feat's client side: the bills, a new one recorded with its lines,
// and a bill's page with its next write, which opens on its lines, its
// VAT by rate and its totals, then its notes; its postings in a tab.
export const bills = collection('bills', {
  title: 'Bills',
  caption: 'What suppliers bill the coop, approved within a mandate and paid from the bank',
  icon: icons.Receipt,
  create: Record,
  columns: [
    { key: 'supplier', label: 'Supplier', kind: 'title', role: 'title', value: (b: Listed) => b.supplier },
    { key: 'label', label: 'For', role: 'sub', value: (b: Listed) => b.label },
    { key: 'id', label: 'Id', kind: 'mono', role: 'hidden', value: (b: Listed) => b.id },
    { key: 'reference', label: 'Their reference', kind: 'mono', role: 'hidden', value: (b: Listed) => b.reference },
    { key: 'category', label: 'Category', kind: 'badge', role: 'hidden', value: (b: Listed) => b.category },
    { key: 'due', label: 'Due', kind: 'date', role: 'meta', value: (b: Listed) => b.due },
    { key: 'total', label: 'Total', kind: 'money', role: 'meta', currency: (b: Listed) => b.currency, value: (b: Listed) => b.total },
    { key: 'standing', label: 'Status', kind: 'status', states: status, role: 'meta', value: (b: Listed) => b.standing, tone: (b: Listed) => overdue(b.standing) ?? 'neutral' },
    { key: 'net', label: 'Before VAT', kind: 'money', role: 'hidden', currency: (b: Listed) => b.currency, value: (b: Listed) => b.net },
    { key: 'vat', label: 'VAT', kind: 'money', role: 'hidden', currency: (b: Listed) => b.currency, value: (b: Listed) => b.vat },
    { key: 'issued', label: 'Dated', kind: 'date', role: 'hidden', value: (b: Listed) => b.issued },
    { key: 'recorded', label: 'Recorded', kind: 'date', role: 'hidden', value: (b: Listed) => b.recorded },
    { key: 'circle', label: 'Circle', kind: 'circle', role: 'hidden', value: (b: Listed & { circle?: string | null }) => b.circle },
  ],
  // The approval queue first: grouped by standing, the soonest due
  // first.
  look: { by: 'standing', sort: { field: 'due', dir: 'asc' }, lanes: { standing: ['overdue', 'recorded', 'approved', 'paid'] } },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const billsTabs = tabs({ overview: 'Overview', postings: 'Postings' })
