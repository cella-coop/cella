import type { Columns, Guard } from '@cella/org-db'
import type { Marking, Seating } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in meeting-membership's guards
// (`server/drivers/pg/001-meeting-membership.sql`, `server/drivers/pg/003-roll.sql` and
// `server/drivers/pg/004-seated.sql`): the payload as `w`, the meeting it names as `m`,
// its circle and its day, and the notary's actor.
const marked: Columns<Marking> = {
  member: { sql: 'w.member' },
  actor: { sql: 'cella.actor()' },
}

const seated: Columns<Seating> = {
  named: { sql: 'w.meeting' },
  meeting: { sql: 'm.id' },
  circle: { sql: 'm.circle' },
  day: { sql: 'm.at::date', type: 'date' },
  actor: { sql: 'cella.actor()' },
}

// Every guard meeting-membership registers, each from its rules.
export const guards = [
  { fn: 'meeting_membership.marks', on: ['meeting-membership:attendance:mark'], columns: marked } satisfies Guard<Marking>,
  { fn: 'meeting_membership.sits', on: ['meeting:item:add', 'meeting:item:move', 'meeting:item:remove'], columns: seated } satisfies Guard<Seating>,
  { fn: 'meeting_membership.records', on: ['meeting-membership:attendance:record'], columns: seated } satisfies Guard<Seating>,
]
