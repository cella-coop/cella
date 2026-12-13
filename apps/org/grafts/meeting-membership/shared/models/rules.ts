import { rule } from '@cella/org-models'

// Meeting-membership's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run
// by the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. Who holds a seat in a circle
// on a day reads core's seats and membership's members, several records:
// those rules are SQL's alone.

// What `meeting_membership.marks` judges: the member the payload marks,
// and who wrote it.
export interface Marking {
  member: string | null
  actor: string | null
}

// What `meeting_membership.sits` and `meeting_membership.records` judge:
// the meeting the payload names, its id null where there is none, and
// who wrote it.
export interface Seating {
  meeting: string | null
  actor: string | null
}

const mark = 'meeting-membership:attendance:mark'
const record = 'meeting-membership:attendance:record'
const items = ['meeting:item:add', 'meeting:item:move', 'meeting:item:remove']

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Marking>({
    on: mark,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'a member marks their own attendance alone', fix: 'Mark yourself, or ask the minutes\' keeper to record another.' },
  }),
  rule<Seating>({
    on: [...items, record],
    when: (s) => s.meeting.exists(),
    refuse: { reason: 'no such meeting', fix: 'Name a meeting the coop holds.' },
  }),
  rule<Seating>({
    on: items,
    when: (s) => s.actor.exists(),
    refuse: { reason: 'an agenda is drawn up by a member of its circle, and this write has no actor', fix: 'Draw it up as a member.' },
  }),
  rule({
    on: items,
    sqlOnly: 'several records: the actor\'s seats in the meeting\'s circle on the verdict date, by circle_person.sits_in',
    refuse: { reason: 'the actor holds no seat in the meeting\'s circle: its agenda is its members\'', fix: 'Ask a member seated in its circle.' },
  }),
  rule({
    on: record,
    sqlOnly: 'several records: the seats in the meeting\'s circle on its day, by circle.seated',
    refuse: { reason: 'the member holds no seat in the meeting\'s circle on its day', fix: 'Let them mark themselves, as a guest.' },
  }),
]
