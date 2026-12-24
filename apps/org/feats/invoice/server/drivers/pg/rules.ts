import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import { identified, numbered, payable, type Invoiced } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in invoice's guards
// (`server/drivers/pg/001-invoice.sql`, `007-identified.sql`): the invoice as `i`,
// its series as `s`, the mentions `invoice.identified` finds blank as
// `m`, and the notary's verdict date. Each of the
// invoice's and its series' is null where the payload names no invoice,
// so each compares with `IS NOT DISTINCT FROM`.
const columns: Columns<Invoiced> = {
  named: { sql: 'x.id' },
  id: { sql: 'i.id' },
  issued: { sql: 'i.issued' },
  voided: { sql: 'i.voided' },
  next: { sql: 's.next' },
  after: { sql: 'i.number + 1' },
  series: { sql: 'i.series' },
  before: { sql: 'invoice.number_id(i.series, i.number - 1)' },
  missing: { sql: "array_to_string(m.missing, ', ')" },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard invoice registers: its four from rules, `numbered` and
// `identified` on issue and `payable` on a payment each naming its own,
// and its body's three, SQL's alone, as every body's are.
export const guards: Guard<Invoiced>[] = [
  { fn: 'invoice.numbered', on: ['invoice:invoice:issue'], columns, rules: numbered },
  { fn: 'invoice.identified', on: ['invoice:invoice:issue'], columns, rules: identified },
  { fn: 'invoice.payable', on: ['invoice:invoice:payment'], columns, rules: payable },
  { fn: 'invoice.voids', on: ['invoice:invoice:void'], columns },
  ...bodyGuards('invoice'),
]
