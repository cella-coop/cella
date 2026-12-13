import { rule, type Day } from '@cella/org-models'
import type { Status } from './expense.ts'

// Expense's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/001-expense.sql` are
// the authority, run by the notary; the pg driver compiles each rule to the
// `WHEN` its guard refuses under, and expense's tests hold the two equal,
// token for token, and refusing and allowing alike.
//
// A guard judges a write as it leaves the expense, so a rule reads that:
// the expense after the write, the write's payload and who wrote it when.

// What a guard judges.
export interface Written {
  // The expense the payload names, as the write leaves it; every field
  // null where there is no such expense.
  id: string | null
  member: string | null
  day: Day | null
  status: Status | null
  submitted: Day | null
  decided: Day | null
  decider: string | null
  reimbursed: Day | null
  // Its currency, and what it comes to, VAT included, in that
  // currency's minor units: cents of a euro.
  currency: string | null
  total: number | null
  // The currency the payload names, the coop's base where it names none,
  // and the amount it names in that currency's minor units.
  paid: string | null
  amount: number | null
  // The status a decision moves it to: approved, or refused.
  to: Status
  // Who writes, and the write's verdict date.
  actor: string | null
  today: Day
}

const capture = 'expense:expense:capture'
const submit = 'expense:expense:submit'
const approve = 'expense:expense:approve'
const refuse = 'expense:expense:refuse'
const reimburse = 'expense:expense:reimburse'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Written>({
    on: [capture, submit, approve, refuse, reimburse],
    when: (s) => s.id.exists(),
    refuse: { reason: 'no such expense', fix: 'Name an expense the coop holds.' },
  }),
  rule<Written>({
    on: [capture, submit],
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'an expense is claimed and submitted by its member alone', fix: 'Sign in as the member who spent it.' },
  }),
  rule<Written>({
    on: capture,
    when: (s) => s.day.le(s.today),
    refuse: { reason: 'an expense is spent on a day that has come', fix: 'Date it today or earlier.' },
  }),
  rule<Written>({
    on: submit,
    when: (s) => s.status.eq('submitted').and(s.submitted.eq(s.today)),
    refuse: { reason: 'the write did not submit the expense on its day', fix: 'Submit a draft.' },
  }),
  rule<Written>({
    on: [approve, refuse],
    when: (s) => s.status.eq(s.to).and(s.decided.eq(s.today)).and(s.decider.eq(s.actor)),
    refuse: { reason: 'the write did not decide the expense, by its actor on its day', fix: 'Decide a submitted expense.' },
  }),
  rule<Written>({
    on: [approve, refuse],
    when: (s) => s.decider.ne(s.member),
    refuse: { reason: 'a member may not decide their own expense', fix: 'Ask another approver.' },
  }),
  rule<Written>({
    on: reimburse,
    when: (s) => s.status.eq('reimbursed').and(s.reimbursed.eq(s.today)),
    refuse: { reason: 'the write did not reimburse the expense on its day', fix: 'Reimburse an approved expense.' },
  }),
  rule<Written>({
    on: [approve, refuse, reimburse],
    when: (s) => s.paid.eq(s.currency),
    refuse: { reason: 'the payload names another currency than the expense is in', fix: 'Name the expense\'s own currency.' },
  }),
  rule<Written>({
    on: [approve, refuse, reimburse],
    when: (s) => s.amount.eq(s.total),
    refuse: { reason: 'the payload names another amount than the expense comes to', fix: 'Name its whole amount, VAT included.' },
  }),
]
