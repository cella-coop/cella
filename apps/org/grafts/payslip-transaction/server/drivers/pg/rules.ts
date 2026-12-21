import type { Columns, Guard } from '@cella/org-db'
import type { Posting } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in payslip-transaction's guards
// (`server/drivers/pg/001-payslip-transaction.sql`): the payload as `x`,
// the run as `r`, the posting of its event as `p`, its entry as `e`; an
// accrual is dated on the run's last day, a payment on the day the run
// was paid.
const posted = { month: { sql: 'x.month' }, run: { sql: 'r.month' }, claimed: { sql: 'x.entry' }, entry: { sql: 'p.entry' }, dated: { sql: 'e.date' } } as const

const accrued: Columns<Posting> = { ...posted, event: { sql: "'accrual'" }, due: { sql: 'payslip.after(r.month) - 1' } }

const paid: Columns<Posting> = { ...posted, event: { sql: "'payment'" }, due: { sql: 'r.paid' } }

// Every guard payslip-transaction registers, each from its rules.
export const guards = [
  { fn: 'payslip_transaction.accrued', on: ['payslip:run:approve'], columns: accrued } satisfies Guard<Posting>,
  { fn: 'payslip_transaction.paid', on: ['payslip:run:pay'], columns: paid } satisfies Guard<Posting>,
]
