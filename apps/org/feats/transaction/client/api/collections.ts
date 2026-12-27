import { icons, collection } from '@cella/org-ui'
import type { Journaled } from '../../shared/models/transaction.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

// The feat's client side: the journal as the shell's transactions, and an
// entry's page, named by its label, which opens on its lines, then its
// notes.
export const transactions = collection('transactions', {
  title: 'Transactions',
  caption: 'The journal: every transaction in order',
  icon: icons.ArrowsLeftRight,
  columns: [
    { key: 'label', label: 'Label', kind: 'title', role: 'title', value: (e: Journaled) => e.label },
    { key: 'id', label: 'Entry', kind: 'mono', role: 'hidden', value: (e: Journaled) => e.id },
    { key: 'corrects', label: 'Corrects', kind: 'mono', role: 'hidden', value: (e: Journaled) => e.corrects },
    { key: 'date', label: 'Date', kind: 'date', role: 'meta', value: (e: Journaled) => e.date },
    { key: 'amount', label: 'Amount', kind: 'money', role: 'meta', currency: (e: Journaled) => e.currency, value: (e: Journaled) => e.amount },
  ],
  // Read by what happened, month by month, the latest first.
  look: { by: 'date', sort: { field: 'date', dir: 'desc' } },
})
