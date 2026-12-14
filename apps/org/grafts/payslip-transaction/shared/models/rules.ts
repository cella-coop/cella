import { rule, type Day } from '@cella/org-models'

// Payslip-transaction's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/001-payslip-transaction.sql`
// are the authority, run by the notary; its pg driver lists them and
// compiles each rule to the `WHEN` its guard refuses under, and its
// conformance test holds the two equal, and refusing and allowing alike.
// Whether the entry's lines are the event's reads the run's payslips and
// the entry's lines, several records: that rule is SQL's alone.

// What `payslip_transaction.accrued` and `.paid` judge: the run of the
// month the payload names, the posting of its event and its entry's day,
// each null where there is none, and the day the event is dated on.
export interface Posting {
  // Its month, where the run is there.
  run: string | null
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
    refuse: { reason: 'no run for the month', fix: 'Prepare the month\'s run first.' },
  }),
  rule<Posting>({
    on: [approve, pay],
    when: (s) => s.entry.exists(),
    refuse: { reason: 'the run posted no entry for the event', fix: 'Post the event in the books in the same write.' },
  }),
  rule<Posting>({
    on: [approve, pay],
    when: (s) => s.dated.eq(s.due),
    refuse: { reason: 'the entry is not dated on the run\'s event', fix: 'Date its accrual on the run\'s last day, its payment on the day it was paid.' },
  }),
  rule({
    on: [approve, pay],
    sqlOnly: 'several records: the entry\'s lines against the event\'s, summed from the run\'s payslips, and what a graft above adds in balance, by payslip_transaction.unposted',
    refuse: { reason: 'the entry does not post the run\'s event', fix: 'Post exactly the event\'s lines.' },
  }),
]
