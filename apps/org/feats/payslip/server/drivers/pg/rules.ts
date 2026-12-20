import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Running } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in payslip's guards
// (`server/drivers/pg/001-payslip.sql`): the payload as `x`, the run as
// `r`, and the notary's actor and verdict date; what the rules SQL alone
// judges read, by the month the payload names, alike in every guard.
const columns: Columns<Running> = {
  month: { sql: 'x.month' },
  run: { sql: 'r.month' },
  generated: { sql: 'r.generated' },
  approved: { sql: 'r.approved' },
  approver: { sql: 'r.approver' },
  paid: { sql: 'r.paid' },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
  currencies: { sql: "SELECT string_agg(DISTINCT p.currency::text, ' and ' ORDER BY p.currency::text) FROM payslip.payslip p WHERE p.month = x.month" },
  top: { sql: 'SELECT max(cella.minor(p.gross)) FROM payslip.payslip p WHERE p.month = x.month' },
  bottom: { sql: 'SELECT min(cella.minor(p.gross)) FROM payslip.payslip p WHERE p.month = x.month' },
  ratio: { sql: 'SELECT t.ratio FROM payslip.terms t' },
}

// Every guard payslip registers: its three from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards: Guard<Running>[] = [
  { fn: 'payslip.generates', on: ['payslip:run:generate'], columns },
  { fn: 'payslip.approves', on: ['payslip:run:approve'], columns },
  { fn: 'payslip.pays', on: ['payslip:run:pay'], columns },
  ...bodyGuards('payslip'),
]
