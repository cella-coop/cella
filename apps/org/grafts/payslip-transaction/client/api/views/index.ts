import type { App } from '@cella/org-ui'
import type { Posted } from '../../../shared/models/posting.ts'
import { extend, mounted } from '@cella/org-ui'
import { payslips } from '@cella/org-payslip/bindings'

const says = { accrual: 'accrued the run', payment: 'paid the run', carried: 'the run, carried over' }

// The graft's client side: the entries a payslip's run put in the books.
export const app: App = mounted('payslip-transaction', [], [
  extend(payslips, {
    page: {
      // An entry its reader cannot read, as a Ref they cannot read shows:
      // Restricted, what it posted of the run alone, linking nowhere.
      related: (p: Posted[]) =>
        p.map((x) => (x.entry ? { label: x.entry, sub: says[x.event], href: `/transactions/${x.entry}` } : { label: 'Restricted', sub: says[x.event] })),
    },
  }),
])
