import { rule, type Day } from '@cella/org-models'
import type { Status } from './bill.ts'

// Bill's rules, declared once as data (architecture.md, "Rules, enforced
// twice"). Its guards in `core/sql/001-bill.sql` are the authority, run
// by the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the bill, so a rule reads that, the payload and who wrote it
// when.

// What bill's guards judge: the bill the payload names, as the write
// leaves it, every field of it null where there is none.
export interface Judged {
  id: string | null
  status: Status | null
  recorded: Day | null
  recorder: string | null
  approved: Day | null
  approver: string | null
  paid: Day | null
  // What it comes to, in its currency's minor units.
  total: number | null
  // Whether the write merged it into one recorded before, and the amount
  // the payload names.
  merged: boolean
  amount: number | null
  actor: string | null
  today: Day
}

const record = 'bill:bill:record'
const approve = 'bill:bill:approve'
const pay = 'bill:bill:pay'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Judged>({
    on: [record, approve, pay],
    when: (s) => s.id.exists(),
    refuse: { reason: 'no such bill', fix: 'Name a bill the coop holds.' },
  }),
  rule<Judged>({
    on: record,
    when: (s) => s.merged.eq(true).or(s.recorded.eq(s.today).and(s.recorder.eq(s.actor))),
    refuse: { reason: 'the write did not record the bill, by its actor on its day', fix: 'Record a new bill, or merge into one recorded before.' },
  }),
  rule<Judged>({
    on: approve,
    when: (s) => s.status.eq('approved').and(s.approved.eq(s.today)),
    refuse: { reason: 'the write did not approve the bill on its day', fix: 'Approve a recorded bill.' },
  }),
  rule<Judged>({
    on: approve,
    when: (s) => s.approver.ne(s.recorder),
    refuse: { reason: 'who recorded a bill may not approve it too', fix: 'Ask another approver.' },
  }),
  rule<Judged>({
    on: approve,
    when: (s) => s.approver.eq(s.actor),
    refuse: { reason: 'the write did not approve the bill by its actor', fix: 'Approve it as yourself.' },
  }),
  rule<Judged>({
    on: pay,
    when: (s) => s.status.eq('paid').and(s.paid.eq(s.today)),
    refuse: { reason: 'the write did not pay the bill on its day', fix: 'Pay an approved bill.' },
  }),
  rule<Judged>({
    on: [approve, pay],
    when: (s) => s.amount.eq(s.total),
    refuse: { reason: 'the payload names another amount than the bill comes to', fix: 'Name its whole amount.' },
  }),
]
