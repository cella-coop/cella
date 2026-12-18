import type { App } from '@cella/org-ui'
import type { Receipt } from '../../../shared/models/receipt.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { expenses, expensesTabs } from '@cella/org-expense/bindings'

// Its components, each fetched only by a route that draws it.
const Capture = lazy(() => import('../../components/Capture.svelte'))
const Receipts = lazy(() => import('../../components/Receipts.svelte'))

// The graft's client side: the expenses' New form, a claim carrying its
// receipt; how many receipts each holds; and in an expense's Receipts tab
// its receipts, with another attached.
export const app: App = mounted('expense-file', [], [
  extend(expenses, {
    create: Capture,
    columns: [{ key: 'receipts', label: 'Receipts', kind: 'number', role: 'hidden', value: (r: { receipts: number }) => r.receipts }],
    page: {
      // A receipt attached to it that its reader cannot read, as a Ref
      // they cannot read shows: Restricted, a receipt, linking nowhere.
      related: (d: { receipts: Receipt[] }) => d.receipts.filter((r) => r.id === null).map(() => ({ label: 'Restricted', sub: 'receipt' })),
      blocks: [{ tab: expensesTabs.receipts, block: Receipts }],
    },
  }),
])
