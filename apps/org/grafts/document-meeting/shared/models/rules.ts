import { rule } from '@cella/org-models'

// Document-meeting's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guard in `server/drivers/pg/001-document-meeting.sql`
// is the authority, run by the notary; its pg driver lists it and
// compiles each rule to the `WHEN` its guard refuses under, and its
// conformance test holds the two equal, and refusing and allowing alike.
// Each rule refuses in the words its guard says, its reason and its fix,
// each `{field}` the value it read.

// What a minuting's guard judges: the meeting and the document the payload names, and the
// minutes the meeting it names keeps, as the write leaves them, each null
// where there is none.
export interface Minuting {
  meeting: string | null
  named: string | null
  minutes: string | null
}

const minute = 'meeting:meeting:minute'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Minuting>({
    on: minute,
    when: (s) => s.named.exists().not().or(s.minutes.eq(s.named)),
    refuse: { reason: '{named} is not the minutes of {meeting}', fix: 'Name the meeting\'s own minutes.' },
  }),
]
