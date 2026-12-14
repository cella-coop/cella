import { rule, type Day } from '@cella/org-models'

// Bill-transaction's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/001-bill-transaction.sql`
// are the authority, run by the notary; its pg driver lists them and
// compiles each rule to the `WHEN` its guard refuses under, and its
// conformance test holds the two equal, and refusing and allowing alike.
// A guard judges a bill's event as the write leaves its books: its bill,
// its posting and the entry posted. Whether the entry's lines are the
// event's reads several records: that rule is SQL's alone.

// What a posting guard judges: the bill the payload names, the posting
// of the event the guard judges, and its entry, every field null where
// there is none.
export interface Posted {
  bill: string | null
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
    refuse: { reason: 'no such bill', fix: 'Name a bill the coop holds.' },
  }),
  rule<Posted>({
    on: [approve, pay],
    when: (s) => s.entry.exists(),
    refuse: { reason: 'the bill posted no entry for the event', fix: 'Post the event\'s entry with it.' },
  }),
  rule<Posted>({
    on: [approve, pay],
    when: (s) => s.dated.eq(s.day),
    refuse: { reason: 'the entry is not dated on the event\'s day', fix: 'Date the entry on the day of the event.' },
  }),
  rule({
    on: [approve, pay],
    sqlOnly: 'several records: the entry\'s lines against those the bill\'s event posts, by bill_transaction.posts',
    refuse: { reason: 'the entry does not post the bill\'s event', fix: 'Post exactly the event\'s lines.' },
  }),
]
