import { rule, type Day } from '@cella/org-models'
import type { Status } from './expense.ts'

// Expense's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/001-expense.sql` are
// the authority, run by the notary; the pg driver compiles each rule to the
// `WHEN` its guard refuses under, and expense's tests hold the two equal,
// token for token, and refusing and allowing alike.
//
// A guard judges a write as it leaves the expense, so a rule reads that:
// the expense after the write, the write's payload and who wrote it when.
// Each rule refuses in the words its guard says, its reason and its fix,
// a `{field}` in them the value read (architecture/record-changes.md, "Conformance").

// What a guard judges.
export interface Written {
  // The expense the payload names, by the id it names, and as the write
  // leaves it; every field but `named` null where there is no such
  // expense.
  named: string | null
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
const update = 'expense:expense:update'
const submit = 'expense:expense:submit'
const approve = 'expense:expense:approve'
const refuse = 'expense:expense:refuse'
const reimburse = 'expense:expense:reimburse'

// The expense the payload names is there: its handlers refuse a move of
// one that is not in these words before its payload is built.
export const held = rule<Written>({
  on: [capture, update, submit, approve, refuse, reimburse],
  when: (s) => s.id.exists(),
  refuse: { reason: 'no expense {named}', fix: 'Name an expense the coop holds.' },
})

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  held,
  rule<Written>({
    on: [capture, update, submit],
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: '{id} is another member\'s expense, and a member claims, edits and submits only their own', fix: 'Sign in as the member who spent it.' },
  }),
  rule<Written>({
    on: [capture, update],
    when: (s) => s.day.le(s.today),
    refuse: { reason: 'an expense on {day} is in the future', fix: 'Date it {today} or earlier.' },
  }),
  rule<Written>({
    on: update,
    when: (s) => s.status.eq('draft'),
    refuse: { reason: '{id} is {status}, and only a draft is edited', fix: 'Edit a draft: a submitted claim\'s figures never change.' },
  }),
  rule<Written>({
    on: submit,
    when: (s) => s.status.eq('submitted').and(s.submitted.eq(s.today)),
    refuse: { reason: '{id} was not submitted by this write', fix: 'Submit a draft.' },
  }),
  rule<Written>({
    on: [approve, refuse],
    when: (s) => s.status.eq(s.to).and(s.decided.eq(s.today)).and(s.decider.eq(s.actor)),
    refuse: { reason: '{id} was not {to} by this write', fix: 'Decide a submitted expense.' },
  }),
  rule<Written>({
    on: [approve, refuse],
    when: (s) => s.decider.ne(s.member),
    refuse: { reason: 'the claimant may not decide their own expense, {id}', fix: 'Ask another approver.' },
  }),
  rule<Written>({
    on: reimburse,
    when: (s) => s.status.eq('reimbursed').and(s.reimbursed.eq(s.today)),
    refuse: { reason: '{id} was not reimbursed by this write', fix: 'Reimburse an approved expense.' },
  }),
  rule<Written>({
    on: [update, approve, refuse, reimburse],
    when: (s) => s.paid.eq(s.currency),
    refuse: { reason: '{id} is in {currency}, not {paid}', fix: 'Name the expense\'s own currency.' },
  }),
  rule<Written>({
    on: [update, approve, refuse, reimburse],
    when: (s) => s.amount.eq(s.total),
    refuse: { reason: '{id} comes to {total} in minor units of {currency}, not {amount}', fix: 'Name its whole amount, VAT included.' },
  }),
]
