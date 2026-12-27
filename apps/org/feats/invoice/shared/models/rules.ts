import { rule, type Day, type Declared } from '@cella/org-models'

// Invoice's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/001-invoice.sql` are the
// authority, run by the notary; its pg driver lists them and compiles
// each rule to the `WHEN` its guard refuses under, and its conformance
// test holds the two equal, and refusing and allowing alike. A guard
// judges a write as it leaves the invoice, so a rule reads that and the
// day it was written. Whether the number before it was issued, whether
// one before it is dated after it, and whether it holds a payment read
// several records: those rules are SQL's alone. Each rule refuses in the
// words its guard says, its reason and its fix, a `{field}` in them the
// value read (architecture/record-changes.md, "Conformance").

// What invoice's guards judge: the invoice the payload names, as the
// write leaves it, and its series, every field null where there is none.
export interface Invoiced {
  // The invoice the payload names, by its id as named.
  named: string | null
  id: string | null
  issued: Day | null
  voided: Day | null
  // The number its series issues next, and the one after the invoice's.
  next: number | null
  after: number | null
  // Its series, the number before it, by its id, and the mentions it
  // prints left blank, read by the rules SQL holds alone.
  series: string | null
  before: string | null
  missing: string | null
  today: Day
}

const issue = 'invoice:invoice:issue'
const void_ = 'invoice:invoice:void'
const payment = 'invoice:invoice:payment'

// That the payload names an invoice: the first rule of each guard, and
// the words its handlers refuse a write of no invoice in, before evolve.
export const there = rule<Invoiced>({
  on: [issue, payment, void_],
  when: (s) => s.id.exists(),
  refuse: { reason: 'no invoice {named}', fix: 'Name an invoice the coop holds.' },
})

// `invoice.numbered`'s rules, in the order it tries them: the first that
// refuses says why.
export const numbered: Declared[] = [
  there,
  rule<Invoiced>({
    on: issue,
    when: (s) => s.issued.eq(s.today),
    refuse: { reason: '{id} was not issued by this write', fix: 'Issue a new invoice.' },
  }),
  rule<Invoiced>({
    on: issue,
    when: (s) => s.next.eq(s.after),
    refuse: { reason: '{id} is not the last number of {series}', fix: 'Issue the next number of the series.' },
  }),
  rule({
    on: issue,
    sqlOnly: 'several records: the invoice of the number before it in its series',
    refuse: { reason: '{id} leaves a gap: {before} was never issued', fix: 'Issue {before} first.' },
  }),
  rule({
    on: issue,
    sqlOnly: 'several records: the earlier numbers of its series and their days',
    refuse: { reason: '{id} is dated before an earlier number of {series}', fix: 'Issue it on or after the day of the number before it.' },
  }),
]

// `invoice.identified`'s, a second guard on issue: the invoice there,
// and every mention it prints, none blank.
export const identified: Declared[] = [
  there,
  rule({
    on: issue,
    sqlOnly: 'a mention is blank by a pattern match the builder has no term for, and the seller\'s VAT number is due by the invoice\'s lines, several records',
    refuse: { reason: '{id} does not issue without {missing}: an issued invoice is corrected only by a void', fix: 'Give it each before it is issued, the seller\'s by particulars the assembly adopts.' },
  }),
]

// `invoice.payable`'s, on a payment: the invoice there, and not voided,
// since a voided invoice takes no payment.
export const payable: Declared[] = [
  there,
  rule<Invoiced>({
    on: payment,
    when: (s) => s.voided.exists().not(),
    refuse: { reason: '{id} was voided on {voided}, so it takes no payment', fix: 'Record it against the invoice reissued in its place, or refund it.' },
  }),
]

// Every rule of invoice's guards: `numbered`'s, `identified`'s and
// `payable`'s, which each names as its own, and `invoice.voids`'.
export const rules: Declared[] = [
  ...numbered,
  ...identified.filter((r) => !numbered.includes(r)),
  ...payable.filter((r) => !numbered.includes(r)),
  rule<Invoiced>({
    on: void_,
    when: (s) => s.voided.eq(s.today),
    refuse: { reason: '{id} was not voided by this write', fix: 'Void an issued invoice.' },
  }),
  rule({
    on: void_,
    sqlOnly: 'several records: the payments received for the invoice',
    refuse: { reason: '{id} has a payment, so it is not voided', fix: 'Refund or apply what was paid.' },
  }),
]
