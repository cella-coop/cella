import { rule, type Day } from '@cella/org-models'
import type { Status } from './meeting.ts'
import { status } from './status.ts'

// Meeting's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/001-meeting.sql` are the
// authority, run by the notary; its pg driver lists them and compiles
// each rule to the `WHEN` its guard refuses under, and its conformance
// test holds the two equal, and refusing and allowing alike. A guard
// judges a write as it leaves the meeting, so a rule reads that and the
// day it is written. A move's rule is its lifecycle's (`status.ts`),
// placed here in its guard's order; that the meeting was scheduled, the
// meeting's trigger holds, as its lifecycle's `before` rules say.

// What meeting's guards judge: the meeting the payload names, as the
// write leaves it, every field of it null where there is none.
export interface Settling {
  // The meeting as the payload names it, there or not.
  named: string | null
  id: string | null
  status: Status | null
  settled: Day | null
  // The day it meets.
  day: Day | null
  today: Day
}

const hold = 'meeting:meeting:hold'
const cancel = 'meeting:meeting:cancel'

// The meeting is there; a handler refuses one it cannot load in the
// same words, before its payload is built.
export const known = rule<Settling>({
  on: [hold, cancel],
  when: (s) => s.id.exists(),
  refuse: { reason: 'no meeting {named}', fix: 'Name a meeting the coop holds.' },
})

// It is not held before its day; a hold refused before evolve says the
// same.
export const onItsDay = rule<Settling>({
  on: hold,
  when: (s) => s.day.le(s.today),
  refuse: { reason: 'meeting {id} meets on {day}, and is not held before its day', fix: 'Hold it on {day} or after.' },
})

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  known,
  // Its lifecycle's: the write leaves the meeting held, on its day.
  status.after<Settling>(hold),
  onItsDay,
  // Its lifecycle's: the write leaves the meeting cancelled, on its day.
  status.after<Settling>(cancel),
]
