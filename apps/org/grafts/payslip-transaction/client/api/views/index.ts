import type { App } from '@cella/org-ui'
import type { Posted, Entered } from '../../../shared/models/posting.ts'
import { extend, mounted } from '@cella/org-ui'
import { payslips } from '@cella/org-payslip/bindings'
import { transactions } from '@cella/org-transaction/bindings'

const says = { accrual: 'accrued the run', payment: 'paid the run', carried: 'the run, carried over' }

// What an entry does to the run it posts, as the entry's page says it.
const does = { accrual: 'accrues the run', payment: 'pays the run', carried: 'carries the run over' }

// The graft's client side: the entries a payslip's run put in the books,
// and on an entry's page, the run it posts.
export const app: App = mounted('payslip-transaction', [], [
  extend(payslips, {
    page: {
      // An entry its reader cannot read, as a Ref they cannot read shows:
      // Restricted, what it posted of the run alone, linking nowhere.
      related: (p: Posted[]) =>
        p.map((x) => (x.entry ? { label: x.entry, sub: says[x.event], href: `/transactions/${x.entry}` } : { label: 'Restricted', sub: says[x.event] })),
    },
  }),
  // What an entry posts, on its page: the run, by its month, linked to the
  // payslips, or Restricted where its reader cannot read it, its event
  // alone.
  extend(transactions, {
    page: {
      related: (p: Entered[]) =>
        p.map((x) => (x.month ? { label: `Pay run ${x.month}`, sub: does[x.event], href: '/payslips' } : { label: 'Restricted', sub: does[x.event] })),
    },
  }),
])
