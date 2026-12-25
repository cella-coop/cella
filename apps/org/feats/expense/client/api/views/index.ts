import { lazy, icons, card, page, type ViewHandle } from '@cella/org-ui'
import { intended, type Expense } from '../../../shared/models/expense.ts'
import { status } from '../../../shared/models/status.ts'
import { Body } from '@cella/org-body/app'
import { expenses, expensesTabs } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Claim = lazy(() => import('../../components/Claim.svelte'))
const Draft = lazy(() => import('../../components/Draft.svelte'))
const Status = lazy(() => import('../../components/Status.svelte'))

// Each card names who spent it, how much and when.
const expenseCard = card(expenses, ['member', 'total', 'day'])

// An expense's page with its next write, which opens on its claim, its
// amounts and how far it has come, then, while it is a draft, its
// claimant's form editing it, then its notes; its receipts and
// postings the tabs its extenders fill. What it reads, the expense with
// its body, is untyped, as an App's page's is.
const expensePage = page<any>(expenses, {
  layout: 'panels',
  body: Body,
  blocks: [Claim, Draft],
  eyebrow: 'Expense',
  title: (e: Expense) => e.label,
  subtitle: (e: Expense) => e.id,
  // The day it was spent is the Claim panel's header's.
  properties: (e: Expense) => [
    { label: 'Status', value: e.status, kind: 'status', states: status },
    { label: 'Category', value: e.named ? `${e.named}, ${e.category}` : e.category, kind: 'badge' },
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
  tabs: [expensesTabs.overview, expensesTabs.receipts, expensesTabs.postings],
  actions: Status,
  // Its submit and a draft's edit show their result at once, by its own
  // evolve; its verdicts wait for the notary.
  intends: intended,
})

// The feat's client side, by core's specs, which the shell mounts.
export const views: ViewHandle[] = [expenses, expensePage, expenseCard]
