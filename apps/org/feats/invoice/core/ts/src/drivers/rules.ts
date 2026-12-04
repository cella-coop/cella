import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Invoiced } from '../models/rules.ts'

// Where each field a rule reads sits in invoice's guards
// (`core/sql/001-invoice.sql`): the invoice as `i`, its series as `s`,
// and the notary's verdict date. Each of the invoice's and its series'
// is null where the payload names no invoice, so each compares with
// `IS NOT DISTINCT FROM`.
const columns: Columns<Invoiced> = {
  id: { sql: 'i.id' },
  issued: { sql: 'i.issued' },
  voided: { sql: 'i.voided' },
  next: { sql: 's.next' },
  after: { sql: 'i.number + 1' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard invoice registers: its two from rules, the mentions an
// issued invoice carries, and its body's three, SQL's alone, as every
// body's are.
export const guards: Guard<Invoiced>[] = [
  { fn: 'invoice.numbered', on: ['invoice:invoice:issue'], columns },
  {
    fn: 'invoice.identified',
    sqlOnly: 'a mention is blank by a pattern match the builder has no term for, and the seller\'s VAT number is due by the invoice\'s lines, several records; its first WHEN, the invoice there, is numbered\'s first rule on the same command',
  },
  { fn: 'invoice.voids', on: ['invoice:invoice:void'], columns },
  ...bodyGuards('invoice'),
]
