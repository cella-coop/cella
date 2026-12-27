import { rule, type Day } from '@cella/org-models'

// Document-membership's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guard in
// `server/drivers/pg/001-document-membership.sql` is the authority, run by the notary;
// its pg driver lists it and compiles each rule to the `WHEN` its guard
// refuses under, and its conformance test holds the two equal, and
// refusing and allowing alike. A guard judges a write as it leaves the
// reading, so a rule reads that, the payload and who wrote it when.
// Each rule refuses in the words its guard says, its reason and its fix,
// each `{field}` the value it read.

// What a reading's guard judges: the member and the version the payload
// names, the version where it exists, and the day the member's reading
// of it is marked, each null where there is none.
export interface Reading {
  member: string | null
  // The version, as the payload names it.
  named: string | null
  version: string | null
  read: Day | null
  actor: string | null
  today: Day
}

const read = 'document-membership:version:read'

// The version is there; a reading of one not there, or of one its
// reader cannot read, is refused in the same words before its payload is
// built.
export const known = rule<Reading>({
  on: read,
  when: (s) => s.version.exists(),
  refuse: { reason: 'no version {named}', fix: 'Name a version the coop holds.' },
})

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Reading>({
    on: read,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'a member may mark only their own reading', fix: 'Mark a text read as yourself.' },
  }),
  known,
  rule<Reading>({
    on: read,
    when: (s) => s.read.eq(s.today),
    refuse: { reason: 'the write did not mark the reading of {named} on its day', fix: 'Mark the version read.' },
  }),
]
