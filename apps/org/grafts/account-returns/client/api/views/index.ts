import type { App } from '@cella/org-ui'
import type { Ceiling } from '../../../shared/models/ceiling.ts'
import { mounted, extend } from '@cella/org-ui'
import { distributions } from '@cella/org-returns/bindings'

// The graft's client side: on a distribution's page, the rate of interest
// the terms pay on its year, and beside it art. 14's ceiling at the
// assembly that approves it, or the year of the TMO missing; no ceiling
// in a jurisdiction whose data holds no TMO.
export const app: App = mounted('account-returns', [], [
  extend(distributions, {
    page: {
      properties: (c: Ceiling | null) =>
        c
          ? [
              { label: 'Interest at most', value: `${c.rate} %`, lead: 'interest at most' },
              {
                label: `Ceiling in ${c.assembly}`,
                value: c.shown ? `${c.shown} %` : c.missing ? `No TMO held for ${c.missing}` : null,
                lead: `ceiling in ${c.assembly}`,
              },
            ]
          : [],
    },
  }),
])
