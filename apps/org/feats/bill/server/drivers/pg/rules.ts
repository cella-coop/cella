import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Judged } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in bill's guards
// (`server/drivers/pg/001-bill.sql`): the bill as `b`, the payload as `x`, the bill
// it names as `x.bill`, and the
// notary's actor and verdict date. A column never null once the bill
// exists, which the first rule holds, compares with `=`. So does an
// approver, which the rule before may leave null: then it equals no
// recorder, unknown in SQL and unequal in TypeScript, and neither
// refuses.
const columns: Columns<Judged> = {
  named: { sql: 'x.bill' },
  id: { sql: 'b.id' },
  status: { sql: 'b.status', notNull: true },
  recorded: { sql: 'b.recorded' },
  recorder: { sql: 'b.recorder', notNull: true },
  approved: { sql: 'b.approved' },
  approver: { sql: 'b.approver', notNull: true },
  paid: { sql: 'b.paid' },
  total: { sql: 'cella.minor(b.total)', notNull: true },
  merged: { sql: 'x.merged', notNull: true },
  amount: { sql: 'x.amount' },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard bill registers: its three from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards: Guard<Judged>[] = [
  { fn: 'bill.records', on: ['bill:bill:record'], columns },
  { fn: 'bill.approves', on: ['bill:bill:approve'], columns },
  { fn: 'bill.pays', on: ['bill:bill:pay'], columns },
  ...bodyGuards('bill'),
]
