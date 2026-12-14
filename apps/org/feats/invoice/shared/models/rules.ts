import { rule, type Day, type Declared } from '@cella/org-models'

// Invoice's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/001-invoice.sql` are the
// authority, run by the notary; its pg driver lists them and compiles
// each rule to the `WHEN` its guard refuses under, and its conformance
// test holds the two equal, and refusing and allowing alike. A guard
// judges a write as it leaves the invoice, so a rule reads that and the
// day it was written. Whether the number before it was issued, whether
// one before it is dated after it, and whether it holds a payment read
// several records: those rules are SQL's alone.

// What invoice's guards judge: the invoice the payload names, as the
// write leaves it, and its series, every field null where there is none.
export interface Invoiced {
  id: string | null
  issued: Day | null
  voided: Day | null
  // The number its series issues next, and the one after the invoice's.
  next: number | null
  after: number | null
  today: Day
}

const issue = 'invoice:invoice:issue'
const void_ = 'invoice:invoice:void'

// That the payload names an invoice: the first rule of each guard.
const there = rule<Invoiced>({
  on: [issue, void_],
  when: (s) => s.id.exists(),
  refuse: { reason: 'no such invoice', fix: 'Name an invoice the coop holds.' },
})

// `invoice.numbered`'s rules, in the order it tries them: the first that
// refuses says why.
export const numbered: Declared[] = [
  there,
  rule<Invoiced>({
    on: issue,
    when: (s) => s.issued.eq(s.today),
    refuse: { reason: 'the write did not issue the invoice on its day', fix: 'Issue a new invoice.' },
  }),
  rule<Invoiced>({
    on: issue,
    when: (s) => s.next.eq(s.after),
    refuse: { reason: 'the invoice is not the last number of its series', fix: 'Issue the next number of the series.' },
  }),
  rule({
    on: issue,
    sqlOnly: 'several records: the invoice of the number before it in its series',
    refuse: { reason: 'the invoice leaves a gap in its series', fix: 'Issue the number before it first.' },
  }),
  rule({
    on: issue,
    sqlOnly: 'several records: the earlier numbers of its series and their days',
    refuse: { reason: 'the invoice is dated before an earlier number of its series', fix: 'Issue it on or after the day of the number before it.' },
  }),
]

// `invoice.identified`'s, a second guard on issue: the invoice there,
// and every mention it prints, none blank.
export const identified: Declared[] = [
  there,
  rule({
    on: issue,
    sqlOnly: 'a mention is blank by a pattern match the builder has no term for, and the seller\'s VAT number is due by the invoice\'s lines, several records',
    refuse: { reason: 'the invoice does not issue without each mention it prints', fix: 'Have the assembly adopt particulars marking each.' },
  }),
]

// Every rule of invoice's guards: `numbered`'s, `identified`'s, which
// each names as its own on issue, and `invoice.voids`'.
export const rules: Declared[] = [
  ...numbered,
  ...identified.filter((r) => !numbered.includes(r)),
  rule<Invoiced>({
    on: void_,
    when: (s) => s.voided.eq(s.today),
    refuse: { reason: 'the write did not void the invoice on its day', fix: 'Void an issued invoice.' },
  }),
  rule({
    on: void_,
    sqlOnly: 'several records: the payments received for the invoice',
    refuse: { reason: 'the invoice has a payment, so it is not voided', fix: 'Refund or apply what was paid.' },
  }),
]
