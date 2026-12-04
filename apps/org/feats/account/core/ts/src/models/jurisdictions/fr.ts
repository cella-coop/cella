// France's: the plan comptable général's codes (ANC regulation 2014-03),
// those Lanterne keeps.
import type { Levels } from '@cella/org-models'
import type { ChartJurisdiction } from '../jurisdiction.ts'

export default {
  FR: {
    codes: {
      'paid-capital': '1013',
    },
  },
} satisfies Levels<'FR', ChartJurisdiction>
