import { rule, type Day } from '@cella/org-models'

// Payslip-transaction's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/001-payslip-transaction.sql`
// are the authority, run by the notary; its pg driver lists them and
// compiles each rule to the `WHEN` its guard refuses under, and its
// conformance test holds the two equal, and refusing and allowing alike.
// Whether the entry's lines are the event's reads the run's payslips and
// the entry's lines, several records: those rules, one where the entry
// lacks a line of the event's and one where what it carries beyond them
// is not a graft's lines in balance, are SQL's alone. Each rule
// refuses in the words its guard says, its reason and its fix, a
// `{field}` in them the value read (architecture/record-changes.md, "Conformance").

// What `payslip_transaction.accrued` and `.paid` judge: the run of the
// month the payload names, the posting of its event and its entry's day,
// each null where there is none, and the day the event is dated on.
export interface Posting {
  // The month the payload names, and the event the guard judges: its
  // accrual or its payment.
  month: string | null
  event: string | null
  // Its month, where the run is there.
  run: string | null
  // The entry the payload names, which the op binds.
  claimed: string | null
  // The entry the run's event posted.
  entry: string | null
  dated: Day | null
  // The run's last day for its accrual, the day it was paid for its
  // payment.
  due: Day | null
}

const approve = 'payslip:run:approve'
const pay = 'payslip:run:pay'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Posting>({
    on: [approve, pay],
    when: (s) => s.run.exists(),
    refuse: { reason: 'no run for {month}', fix: 'Prepare the month\'s run first.' },
  }),
  rule<Posting>({
    on: [approve, pay],
    when: (s) => s.entry.exists(),
    refuse: { reason: '{month}\'s run posted no {event}', fix: 'Post the event in the books in the same write.' },
  }),
  rule<Posting>({
    on: [approve, pay],
    when: (s) => s.claimed.exists().and(s.claimed.eq(s.entry)),
    refuse: { reason: 'the write names {claimed}, not {entry}, the entry {month}\'s {event} posted', fix: 'Name the entry the event posted.' },
  }),
  rule<Posting>({
    on: [approve, pay],
    when: (s) => s.dated.eq(s.due),
    refuse: { reason: '{entry} is dated {dated}, not on {month}\'s {event}, {due}', fix: 'Date its accrual on the run\'s last day, its payment on the day it was paid.' },
  }),
  rule({
    on: [approve, pay],
    sqlOnly: 'several records: the entry\'s lines against the event\'s, summed from the run\'s payslips, by payslip_transaction.unposted',
    refuse: { reason: '{entry} does not post {month}\'s {event}', fix: 'Post exactly the event\'s lines.' },
  }),
  rule({
    on: [approve, pay],
    sqlOnly: 'several records: the entry\'s lines beyond the event\'s, against the bank, the event\'s own accounts and their balance, by payslip_transaction.unposted',
    refuse: {
      reason: '{entry} posts more than {month}\'s {event}, and not in balance away from its own accounts and the bank',
      fix: 'Post a graft\'s added lines in balance, crediting neither the bank nor the event\'s own accounts.',
    },
  }),
]
