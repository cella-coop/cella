import { lazy, icons, type App } from '@cella/org-ui'
import { categories, intended, type Expense } from '../../../shared/models/expense.ts'
import { status } from '../../../shared/models/status.ts'
import { Body } from '@cella/org-body/app'

// Its components, each fetched only by a route that draws it.
const Capture = lazy(() => import('../../components/Capture.svelte'))
const Claim = lazy(() => import('../../components/Claim.svelte'))
const Status = lazy(() => import('../../components/Status.svelte'))

const category = (e: Expense) => categories.find((c) => c.code === e.category)?.label ?? e.category

// The feat's client side: the expenses as a board by status, on which a
// card dragged into the next column is that column's write; a new claim
// as the acting member; and an expense's page with its next write, which
// opens on its claim, its amounts and how far it has come, then its
// notes; its receipts and postings the tabs its extenders fill.
export const app: App = {
  name: 'expense',
  collections: {
    expenses: {
      view: {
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
        // first, each card naming who spent it, how much and when. Each
        // shift's `from` is the one status `expense.moves` leaves for that
        // write, so the board offers no drop its own lifecycle refuses.
        look: { layout: 'board', by: 'status', sort: { field: 'day', dir: 'desc' }, cards: ['member', 'total', 'day'] },
        shifts: [
          { by: 'status', from: ['draft'], to: ['submitted'], action: 'submit' },
          { by: 'status', from: ['submitted'], to: ['approved'], action: 'approve' },
          { by: 'status', from: ['submitted'], to: ['refused'], action: 'refuse' },
          { by: 'status', from: ['approved'], to: ['reimbursed'], action: 'reimburse' },
        ],
      },
      page: {
        layout: 'panels',
        body: Body,
        blocks: [Claim],
        eyebrow: 'Expense',
        title: (e: Expense) => e.label,
        subtitle: (e: Expense) => e.id,
        // The day it was spent is the Claim panel's header's.
        properties: (e: Expense) => [
          { label: 'Status', value: e.status, kind: 'status', states: status },
          { label: 'Category', value: `${category(e)}, ${e.category}`, kind: 'badge' },
          { label: 'Receipt', value: e.receipt, kind: 'mono', glyph: icons.Paperclip, lead: 'receipt' },
          { label: 'Member', value: e.member, kind: 'person', href: `/people/${e.member}` },
          { label: 'Decided by', value: e.decider, kind: 'person', href: e.decider ? `/people/${e.decider}` : undefined, lead: e.status === 'refused' ? 'refused by' : 'approved by' },
        ],
        activity: (e: Expense) => [
          ...(e.reimbursed ? [{ at: e.reimbursed, text: 'reimbursed' }] : []),
          ...(e.decided ? [{ at: e.decided, text: e.status === 'refused' ? 'refused' : 'approved', who: e.decider ?? undefined }] : []),
          ...(e.submitted ? [{ at: e.submitted, text: 'submitted' }] : []),
          { at: e.day, text: 'spent' },
        ],
        tabs: [
          { id: 'overview', label: 'Overview' },
          { id: 'receipts', label: 'Receipts' },
          { id: 'postings', label: 'Postings' },
        ],
        actions: Status,
        // Its forms' writes show their result at once, by its own evolve.
        intends: intended,
      },
    },
  },
}
