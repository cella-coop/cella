import { lazy, icons, collection, tabs } from '@cella/org-ui'
import type { Account, Period } from '../../shared/models/account.ts'
import type { Terms } from '../../shared/models/terms.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

const Open = lazy(() => import('../components/Open.svelte'))

// A row as its collection lists it: its state, and an account cash or
// other, as their badges show them.
type Listed<T> = T & { state: string }

type Charted = Omit<Account, 'cash'> & { cash: 'cash' | 'other' }

export const adopted = (t: Terms) => (t.adopted ? 'adopted' : 'drafted')

// The feat's client side: the chart of accounts, the periods of the books
// and a period's close, and the statutes' capital clauses, each page
// opening on its panels, then its notes. An account's balance and
// ledger, and a period's entries, are the panels and tabs its extenders
// fill.

// Its columns read a row as an account or as charted, cash or other, so
// it is untyped, as an App's view is.
export const accounts = collection<any>('accounts', {
  title: 'Accounts',
  icon: icons.Bank,
  columns: [
    { key: 'code', label: 'Code', kind: 'mono', role: 'title', value: (a: Account) => a.code },
    { key: 'label', label: 'Account', role: 'sub', value: (a: Account) => a.label },
    { key: 'kind', label: 'Kind', kind: 'badge', role: 'hidden', value: (a: Account) => a.kind },
    { key: 'cash', label: 'Cash', kind: 'badge', role: 'hidden', value: (a: Charted) => a.cash },
  ],
  // Balances compared down a table, by kind, in the chart's order.
  look: { layout: 'table', by: 'kind', hide: ['cash', 'debit', 'credit'], lanes: { kind: ['asset', 'liability', 'equity', 'income', 'expense'] } },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const accountsTabs = tabs({ overview: 'Overview', ledger: 'Ledger' })

export const periods = collection('periods', {
  title: 'Periods',
  icon: icons.Calendar,
  create: Open,
  columns: [
    { key: 'month', label: 'Month', kind: 'title', role: 'title', value: (p: Period) => p.month },
    { key: 'closed', label: 'Closed on', kind: 'date', role: 'meta', value: (p: Period) => p.closed },
    { key: 'state', label: 'State', kind: 'badge', role: 'meta', value: (p: Listed<Period>) => p.state, tone: (p: Period) => (p.closed ? 'neutral' : 'accent') },
  ],
  // Which months can still take entries, the latest first.
  look: { by: 'state', lanes: { state: ['open', 'closed'] } },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const periodsTabs = tabs({ overview: 'Overview', entries: 'Entries' })

export const terms = collection('terms', {
  title: 'Capital',
  caption: 'The statutes’ capital clauses: a share’s value, what an associate subscribes, and how one who leaves is repaid',
  icon: icons.SealCheck,
  columns: [
    { key: 'from', label: 'From', kind: 'title', role: 'title', value: (t: Terms) => String(t.from) },
    { key: 'share', label: 'Share value', kind: 'money', role: 'sub', currency: (t: Terms) => t.currency, value: (t: Terms) => t.share },
    { key: 'minimum', label: 'Fewest shares', kind: 'number', role: 'hidden', value: (t: Terms) => t.minimum },
    { key: 'adopted', label: 'Adopted on', kind: 'date', role: 'hidden', value: (t: Terms) => t.adopted },
    { key: 'state', label: 'State', kind: 'badge', role: 'meta', value: (t: Listed<Terms>) => t.state, tone: (t: Terms) => (t.adopted ? 'positive' : 'accent') },
  ],
})
