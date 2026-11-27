// Canada's: the members' capital under 3100, in the customary four-digit
// codes `transaction`'s data names (no law sets a chart). No ceiling on
// what the capital earns is held: none is set outright here, and a
// province's act that bounds the interest on shares is the bylaws' to
// apply until a lawyer has read it.
import type { Levels } from '@cella/org-models'
import type { ChartJurisdiction } from '../jurisdiction.ts'

export default {
  CA: {
    codes: {
      'paid-capital': '3100',
    },
  },
} satisfies Levels<'CA', ChartJurisdiction>
