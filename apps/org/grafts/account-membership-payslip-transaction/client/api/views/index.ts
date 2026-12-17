import type { App } from '@cella/org-ui'
import { mounted, extend, lazy } from '@cella/org-ui'
import { intended } from '../../../shared/models/evolve.ts'
import { payslips } from '@cella/org-payslip/bindings'
import { people, peopleTabs } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Instalments = lazy(() => import('../../components/Instalments.svelte'))
const Withheld = lazy(() => import('../../components/Withheld.svelte'))

// The graft's client side: an associate's instalments from their pay and
// spreading their subscription, under Own and decide on their page; what a payslip's pay
// withheld, a panel after the payslip's pay.
export const app: App = mounted('account-membership-payslip-transaction', [], [
  extend(people, {
    page: {
      blocks: [{ tab: peopleTabs.membership, block: Instalments }],
      // Spreading shows the plan at once, by its own evolve.
      intends: intended,
    },
  }),
  extend(payslips, { page: { blocks: [Withheld] } }),
])
