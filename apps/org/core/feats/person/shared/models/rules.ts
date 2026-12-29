import { rule, type Day } from '@cella/org-models'

// Person's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by the
// notary; its pg driver lists them and compiles each rule to the `WHEN`
// its guard refuses under, and its conformance test holds the two equal,
// and refusing and allowing alike. A guard judges a write as it leaves
// the record, so a rule reads that, the payload and who wrote it when,
// from which device. Each rule refuses in the words its guard says, its
// reason and its fix, a `{field}` in them the value read, a device by
// the first 16 characters of its key, never a person by their address
// (architecture/record-changes.md, "Conformance").

// What `person.own_profile` judges: the person the payload names, null
// where there is none.
export interface Profiling {
  // Their address, where they are there.
  person: string | null
  actor: string | null
}

// What `person.own_disclosure` judges: the person the payload names,
// whose own figures it opts in or out of open books' disclosure rule,
// null where it names none.
export interface Disclosing {
  person: string | null
  actor: string | null
}

// What `person.forgets` judges: the erasure the payload carries.
export interface Forgetting {
  // Whose data it erases. The classes it erases and restricts are JSON
  // its guard compares as `jsonb`, by a sqlOnly rule.
  subject: string | null
  actor: string | null
}

// What `person.enrols` judges: the address the payload names and the
// device it enrols, as the write leaves it, every field of it null where
// there is none.
export interface Enrolling {
  address: string | null
  // The device the payload names, by the first 16 characters of its key.
  named: string | null
  // The device's key, where it is there, its holder, the day it was
  // enrolled and the device that signed its enrolment.
  key: string | null
  holder: string | null
  enrolled: Day | null
  enrolledBy: string | null
  actor: string | null
  // The device that signed the write.
  device: string | null
  today: Day
}

// What `person.revokes` judges: the device the payload names, as the
// write leaves it, every field of it null where there is none.
export interface Revoking {
  // The device the payload names, by the first 16 characters of its key.
  named: string | null
  key: string | null
  holder: string | null
  revoked: Day | null
  actor: string | null
  today: Day
}

const profile = 'person:person:profile'
const disclose = 'person:person:disclose'
const forget = 'person:person:forget'
const enrol = 'person:device:enrol'
const revoke = 'person:device:revoke'

// The rules a handler refuses in before its payload is built, each in
// its guard's words.
export const known = rule<Profiling>({
  on: profile,
  when: (s) => s.person.exists(),
  refuse: { reason: 'no such person', fix: 'Name a person the coop knows.' },
})
export const ownProfile = rule<Profiling>({
  on: profile,
  when: (s) => s.person.eq(s.actor),
  refuse: { reason: 'a person edits their own profile alone', fix: 'Sign in as the person whose profile it is.' },
})
export const ownFigures = rule<Disclosing>({
  on: disclose,
  when: (s) => s.person.eq(s.actor),
  refuse: {
    reason: 'a person opts their own figures in or out of open books\' disclosure rule alone',
    fix: 'Sign in as the person whose figures they are: no mandate, motion or role opts in for them.',
  },
})
export const erasing = rule<Forgetting>({
  on: forget,
  when: (s) => s.subject.exists(),
  refuse: { reason: 'the write erases nothing', fix: 'Name whose contact details to erase.' },
})
export const ownDetails = rule<Forgetting>({
  on: forget,
  when: (s) => s.subject.eq(s.actor),
  refuse: { reason: 'a person erases their own contact details alone', fix: 'Sign in as the person whose details they are.' },
})
export const forThemselves = rule<Enrolling>({
  on: enrol,
  when: (s) => s.address.eq(s.actor),
  refuse: { reason: 'a person enrols a device for their own address alone', fix: 'Sign in as the person the device is for.' },
})
export const enrolledHere = rule<Enrolling>({
  on: enrol,
  when: (s) => s.holder.eq(s.actor).and(s.enrolledBy.eq(s.device)).and(s.enrolled.eq(s.today)),
  refuse: { reason: 'device {named} was not enrolled by this write', fix: 'Enrol a new device from one of your own.' },
})
export const held = rule<Revoking>({
  on: revoke,
  when: (s) => s.key.exists(),
  refuse: { reason: 'no device {named} is enrolled', fix: 'Name a device the coop holds.' },
})
export const ownDevice = rule<Revoking>({
  on: revoke,
  when: (s) => s.holder.eq(s.actor),
  refuse: { reason: 'device {named} is another person\'s, and a person revokes only their own', fix: 'Sign in as the person whose device it is.' },
})
export const revokedHere = rule<Revoking>({
  on: revoke,
  when: (s) => s.revoked.eq(s.today),
  refuse: { reason: 'device {named} was not revoked by this write', fix: 'Revoke a device not yet revoked.' },
})

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  known,
  ownProfile,
  ownFigures,
  erasing,
  ownDetails,
  // It erases `["contact"]` and restricts `[]`, as jsonb.
  rule({
    on: forget,
    sqlOnly: 'compares jsonb, which the builder has no term for: one JSON has many texts',
    refuse: { reason: 'a person erases their contact details alone', fix: 'Erase the class contact, and restrict nothing.' },
  }),
  forThemselves,
  rule<Enrolling>({
    on: enrol,
    when: (s) => s.key.exists(),
    refuse: { reason: 'no device {named} is enrolled', fix: 'Enrol the device the payload names.' },
  }),
  enrolledHere,
  held,
  ownDevice,
  revokedHere,
]
