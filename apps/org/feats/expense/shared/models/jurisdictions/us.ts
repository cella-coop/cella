// The United States': no law sets a chart of accounts, so these are a
// small business's customary four-digit expense codes, in the 6000s
// beside the wages, 6000, and the employer's contributions, 6100,
// transaction's data posts to. No state or locality changes them.
import type { Levels } from '@cella/org-models'
import type { ExpenseJurisdiction } from '../jurisdiction.ts'

export default {
  US: {
    categories: [
      { code: '6200', label: 'Travel' },
      { code: '6210', label: 'Meals and entertainment' },
      { code: '6300', label: 'Office supplies' },
      { code: '6400', label: 'Telephone, internet and postage' },
      { code: '6410', label: 'Software and subscriptions' },
    ],
  },
} satisfies Levels<'US', ExpenseJurisdiction>
