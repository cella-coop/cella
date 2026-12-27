import { lazy, icons, collection, tabs } from '@cella/org-ui'
import { categories, type Expense } from '../../shared/models/expense.ts'
import { status } from '../../shared/models/status.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

// Its components, each fetched only by a route that draws it.
const Capture = lazy(() => import('../components/Capture.svelte'))

export const category = (e: Expense) => categories.find((c) => c.code === e.category)?.label ?? e.category

// The expenses as a board by status, on which a card dragged into the
// next column is that column's write, and a new claim as the acting
// member.
export const expenses = collection<Expense>('expenses', {
  title: 'Expenses',
  caption: 'What members spent for the coop, approved within a mandate and paid back',
  icon: icons.Wallet,
  create: Capture,
  columns: [
    { key: 'label', label: 'Expense', kind: 'title', role: 'title', value: (e: Expense) => e.label },
    { key: 'id', label: 'Id', kind: 'mono', role: 'hidden', value: (e: Expense) => e.id },
    { key: 'category', label: 'Category', kind: 'badge', role: 'hidden', value: (e: Expense) => e.category },
    { key: 'day', label: 'Spent on', kind: 'date', role: 'meta', value: (e: Expense) => e.day },
    { key: 'total', label: 'Amount', kind: 'money', role: 'meta', currency: (e: Expense) => e.currency, value: (e: Expense) => e.total },
    { key: 'status', label: 'Status', kind: 'status', states: status, role: 'meta', value: (e: Expense) => e.status },
    { key: 'net', label: 'Before VAT', kind: 'money', role: 'hidden', currency: (e: Expense) => e.currency, value: (e: Expense) => e.net },
    { key: 'vat', label: 'VAT', kind: 'money', role: 'hidden', currency: (e: Expense) => e.currency, value: (e: Expense) => e.vat },
    { key: 'decided', label: 'Decided', kind: 'date', role: 'hidden', value: (e: Expense) => e.decided },
    { key: 'member', label: 'Member', kind: 'person', role: 'hidden', value: (e: Expense) => e.member },
    { key: 'circle', label: 'Circle', kind: 'circle', role: 'hidden', value: (e: Expense & { circle?: string | null }) => e.circle },
  ],
  // A board by status, whose moves are the writes; the latest spent
  // first. Each shift's `from` is the one status `expense.moves` leaves
  // for that write, so the board offers no drop its own lifecycle refuses.
  look: { layout: 'board', by: 'status', sort: { field: 'day', dir: 'desc' } },
  shifts: [
    { by: 'status', from: ['draft'], to: ['submitted'], action: 'submit' },
    { by: 'status', from: ['submitted'], to: ['approved'], action: 'approve' },
    { by: 'status', from: ['submitted'], to: ['refused'], action: 'refuse' },
    { by: 'status', from: ['approved'], to: ['reimbursed'], action: 'reimburse' },
  ],
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const expensesTabs = tabs({ overview: 'Overview', receipts: 'Receipts', postings: 'Postings' })
