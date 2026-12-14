import { rule, type Day } from '@cella/org-models'
import type { Status } from './meeting.ts'

// Meeting's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/001-meeting.sql` are the
// authority, run by the notary; its pg driver lists them and compiles
// each rule to the `WHEN` its guard refuses under, and its conformance
// test holds the two equal, and refusing and allowing alike. A guard
// judges a write as it leaves the meeting, so a rule reads that and the
// day it is written.

// What meeting's guards judge: the meeting the payload names, as the
// write leaves it, every field of it null where there is none.
export interface Settling {
  id: string | null
  status: Status | null
  settled: Day | null
  // The day it meets.
  day: Day | null
  today: Day
}

const hold = 'meeting:meeting:hold'
const cancel = 'meeting:meeting:cancel'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Settling>({
    on: [hold, cancel],
    when: (s) => s.id.exists(),
    refuse: { reason: 'no such meeting', fix: 'Name a meeting the coop holds.' },
  }),
  rule<Settling>({
    on: hold,
    when: (s) => s.status.eq('held').and(s.settled.eq(s.today)),
    refuse: { reason: 'the write did not hold the meeting on its day', fix: 'Hold a scheduled meeting.' },
  }),
  rule<Settling>({
    on: hold,
    when: (s) => s.day.le(s.today),
    refuse: { reason: 'a meeting is not held before its day', fix: 'Hold it on its day or after.' },
  }),
  rule<Settling>({
    on: cancel,
    when: (s) => s.status.eq('cancelled').and(s.settled.eq(s.today)),
    refuse: { reason: 'the write did not cancel the meeting on its day', fix: 'Cancel a scheduled meeting.' },
  }),
]
