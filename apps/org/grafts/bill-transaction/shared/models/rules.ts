import { rule, type Day } from '@cella/org-models'

// Bill-transaction's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/001-bill-transaction.sql`
// are the authority, run by the notary; its pg driver lists them and
// compiles each rule to the `WHEN` its guard refuses under, and its
// conformance test holds the two equal, and refusing and allowing alike.
// A guard judges a bill's event as the write leaves its books: its bill,
// its posting and the entry posted. Whether the entry's lines are the
// event's reads several records: that rule is SQL's alone. Each rule
// refuses in the words its guard says, its reason and its fix, each
// `{field}` the value it read.

// What a posting guard judges: the bill the payload names, as it names
// it and as it is, the posting of the event the guard judges, and its
// entry, every field null where there is none.
export interface Posted {
  named: string | null
  bill: string | null
  // The entry the payload names, which the op binds.
  claimed: string | null
  // The entry the event posted, and the day it is dated.
  entry: string | null
  dated: Day | null
  // The day of the event: the bill's approval, or its payment.
  day: Day | null
}

const approve = 'bill:bill:approve'
const pay = 'bill:bill:pay'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Posted>({
    on: [approve, pay],
    when: (s) => s.bill.exists(),
    refuse: { reason: 'no bill {named}', fix: 'Name a bill the coop holds.' },
  }),
  rule<Posted>({
    on: [approve, pay],
    when: (s) => s.entry.exists(),
    refuse: { reason: '{bill} posted no entry for the event', fix: 'Post the event\'s entry with it.' },
  }),
  rule<Posted>({
    on: [approve, pay],
    when: (s) => s.claimed.exists().and(s.claimed.eq(s.entry)),
    refuse: { reason: 'the write names {claimed}, not {entry}, the entry {bill}\'s event posted', fix: 'Name the entry the event posted.' },
  }),
  rule<Posted>({
    on: [approve, pay],
    when: (s) => s.dated.eq(s.day),
    refuse: { reason: '{entry} is dated {dated}, not {day}, the event\'s day', fix: 'Date the entry on the day of the event.' },
  }),
  rule({
    on: [approve, pay],
    sqlOnly: 'several records: the entry\'s lines against those the bill\'s event posts, by bill_transaction.posts',
    refuse: { reason: '{entry} does not post {bill}\'s event', fix: 'Post exactly the event\'s lines.' },
  }),
]
