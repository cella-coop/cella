// France's: accounts of class 6 of the plan comptable général (ANC
// regulation 2014-03), those Lanterne charges its expenses to.
import type { Levels } from '@cella/org-models'
import type { ExpenseJurisdiction } from '../jurisdiction.ts'

export default {
  FR: {
    categories: [
      { code: '6251', label: 'Travel' },
      { code: '6256', label: 'Missions' },
      { code: '6257', label: 'Receptions' },
      { code: '606', label: 'Supplies' },
      { code: '626', label: 'Post, telecoms and software' },
    ],
  },
} satisfies Levels<'FR', ExpenseJurisdiction>
