// The United Kingdom's: the nominal ledger of cella's own that the
// journal's data keeps, the members' withdrawable shares under share
// capital.
import type { Levels } from '@cella/org-models'
import type { ChartJurisdiction } from '../jurisdiction.ts'

export default {
  GB: {
    codes: {
      'paid-capital': '3000',
    },
  },
} satisfies Levels<'GB', ChartJurisdiction>
