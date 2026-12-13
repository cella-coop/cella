import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Running } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in payslip's guards
// (`server/drivers/pg/001-payslip.sql`): the run as `r`, and the notary's actor
// and verdict date.
const columns: Columns<Running> = {
  run: { sql: 'r.month' },
  generated: { sql: 'r.generated' },
  approved: { sql: 'r.approved' },
  approver: { sql: 'r.approver' },
  paid: { sql: 'r.paid' },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard payslip registers: its three from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards: Guard<Running>[] = [
  { fn: 'payslip.generates', on: ['payslip:run:generate'], columns },
  { fn: 'payslip.approves', on: ['payslip:run:approve'], columns },
  { fn: 'payslip.pays', on: ['payslip:run:pay'], columns },
  ...bodyGuards('payslip'),
]
