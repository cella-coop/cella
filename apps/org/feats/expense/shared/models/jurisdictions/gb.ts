// The UK's: accounts of the overheads, 6, of the nominal ledger
// transaction's data keeps for the UK, cella's own, the building lane's
// coinage, beside its staff costs from 7000; its VAT return sums them
// into its purchases and its accounts into the administrative expenses.
import type { Levels } from '@cella/org-models'
import type { ExpenseJurisdiction } from '../jurisdiction.ts'

export default {
  GB: {
    categories: [
      { code: '6200', label: 'Travel' },
      { code: '6210', label: 'Subsistence and entertainment' },
      { code: '6300', label: 'Office supplies' },
      { code: '6400', label: 'Telephone, internet and postage' },
      { code: '6410', label: 'Software and subscriptions' },
    ],
  },
} satisfies Levels<'GB', ExpenseJurisdiction>
