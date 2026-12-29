import { rule, type Day } from '@cella/org-models'

// Expense-transaction's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/001-expense-transaction.sql`
// are the authority, run by the notary; its pg driver lists them and
// compiles each rule to the `WHEN` its guard refuses under, and its
// conformance test holds the two equal, and refusing and allowing alike.
// A guard judges an expense's event as the write leaves its books: its
// expense, its posting and the entry posted. Whether the entry's lines are
// the event's reads several records: that rule is SQL's alone. Each rule
// refuses in the words its guard says, its reason and its fix, a
// `{field}` in them the value read (architecture/record-changes.md, "Conformance").

// What a posting guard judges: the expense the payload names, the posting
// of the event the guard judges, and its entry, every field null where
// there is none.
export interface Posted {
  // The expense the payload names, and the event the guard judges: its
  // charge or its payment.
  named: string | null
  event: string | null
  expense: string | null
  // The entry the payload names, which the op binds.
  claimed: string | null
  // The entry the event posted, and the day it is dated.
  entry: string | null
  dated: Day | null
  // The day of the event: the expense's approval, or its reimbursement.
  day: Day | null
}

const approve = 'expense:expense:approve'
const reimburse = 'expense:expense:reimburse'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Posted>({
    on: [approve, reimburse],
    when: (s) => s.expense.exists(),
    refuse: { reason: 'no expense {named}', fix: 'Name an expense the coop holds.' },
  }),
  rule<Posted>({
    on: [approve, reimburse],
    when: (s) => s.entry.exists(),
    refuse: { reason: '{named} posted no {event}', fix: 'Post the event\'s entry with it.' },
  }),
  rule<Posted>({
    on: [approve, reimburse],
    when: (s) => s.claimed.exists().and(s.claimed.eq(s.entry)),
    refuse: { reason: 'the write names {claimed}, not {entry}, the entry {named}\'s {event} posted', fix: 'Name the entry the event posted.' },
  }),
  rule<Posted>({
    on: [approve, reimburse],
    when: (s) => s.dated.eq(s.day),
    refuse: { reason: '{entry} is dated {dated}, not on {named}\'s {event}, {day}', fix: 'Date the entry on the day of the event.' },
  }),
  rule({
    on: [approve, reimburse],
    sqlOnly: 'several records: the entry\'s lines against those the expense\'s event posts, by expense_transaction.posts',
    refuse: { reason: '{entry} does not post {named}\'s {event}', fix: 'Post exactly the event\'s lines.' },
  }),
]
