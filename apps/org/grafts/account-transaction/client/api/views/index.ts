import type { App } from '@cella/org-ui'
import type { Balance as Balanced } from '../../../shared/models/balance.ts'
import { mounted, extend, base, lazy } from '@cella/org-ui'
import { accounts, accountsTabs, periods, periodsTabs } from '@cella/org-account/bindings'
import { transactions } from '@cella/org-transaction/bindings'

// Its components, each fetched only by a route that draws it.
const Balance = lazy(() => import('../../components/Balance.svelte'))
const Entries = lazy(() => import('../../components/Entries.svelte'))
const Month = lazy(() => import('../../components/Month.svelte'))
const Movements = lazy(() => import('../../components/Movements.svelte'))

// The graft's client side: each account's debits, credits and balance in
// the chart, whether the trial balance agrees, an account's balance on
// its overview and its ledger in its Ledger tab, and a period's entries
// summed on its overview and listed in its Entries tab.
export const app: App = mounted('account-transaction', [], [
  extend(accounts, {
    // The journal's debits and credits over the chart agree when every
    // entry balanced: the whole journal's, which the server says, since
    // a reader may read only some accounts' lines.
    status: (about: { agrees?: boolean } | null) =>
      about?.agrees
        ? { label: 'trial balance agrees', tone: 'positive' }
        : { label: 'trial balance off', tone: 'negative' },
    columns: [
      { key: 'debit', label: 'Debit', kind: 'money', role: 'hidden', currency: base, value: (r: Partial<Balanced>) => r.debit ?? 0 },
      { key: 'credit', label: 'Credit', kind: 'money', role: 'hidden', currency: base, value: (r: Partial<Balanced>) => r.credit ?? 0 },
      { key: 'balance', label: 'Balance', kind: 'money', role: 'meta', currency: base, value: (r: Partial<Balanced>) => r.balance ?? 0 },
    ],
    page: {
      blocks: [Balance, { tab: accountsTabs.ledger, block: Movements }],
    },
  }),
  extend(periods, {
    page: {
      blocks: [Month, { tab: periodsTabs.entries, block: Entries }],
    },
  }),
  // Each entry in the journal wears its category, the accounts it is
  // about, as a chip: green what came in, amber what was spent, plain
  // what only moved between the balance sheet's accounts.
  extend(transactions, {
    columns: [
      {
        key: 'category',
        label: 'Category',
        kind: 'badge',
        role: 'meta',
        value: (r: { category?: string | null }) => r.category ?? null,
        tone: (r: { flow?: string }) => (r.flow === 'income' ? 'positive' : r.flow === 'expense' ? 'warning' : 'neutral'),
      },
    ],
  }),
])
