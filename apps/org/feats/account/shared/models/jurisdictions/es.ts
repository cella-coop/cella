// Spain's: the Plan General de Contabilidad's codes (Real Decreto
// 1514/2007), the members' capital under the capital social.
import type { Levels } from '@cella/org-models'
import type { ChartJurisdiction } from '../jurisdiction.ts'

export default {
  ES: {
    codes: {
      'paid-capital': '100',
    },
  },
} satisfies Levels<'ES', ChartJurisdiction>
