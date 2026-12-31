// Spain's: accounts of group 6 of the Plan General de Contabilidad (Real
// Decreto 1514/2007), its outside services, 62, and its supplies, 602.
import type { Levels } from '@cella/org-models'
import type { ExpenseJurisdiction } from '../jurisdiction.ts'

export default {
  ES: {
    categories: [
      { code: '629', label: 'Travel and other services' },
      { code: '627', label: 'Receptions' },
      { code: '602', label: 'Supplies' },
      { code: '628', label: 'Utilities and telecoms' },
    ],
  },
} satisfies Levels<'ES', ExpenseJurisdiction>
