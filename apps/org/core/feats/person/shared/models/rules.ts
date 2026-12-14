import { rule, type Day } from '@cella/org-models'

// Person's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by the
// notary; its pg driver lists them and compiles each rule to the `WHEN`
// its guard refuses under, and its conformance test holds the two equal,
// and refusing and allowing alike. A guard judges a write as it leaves
// the record, so a rule reads that, the payload and who wrote it when,
// from which device.

// What `person.own_profile` judges: the person the payload names, null
// where there is none.
export interface Profiling {
  // Their address, where they are there.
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
  key: string | null
  holder: string | null
  revoked: Day | null
  actor: string | null
  today: Day
}

const profile = 'person:person:profile'
const forget = 'person:person:forget'
const enrol = 'person:device:enrol'
const revoke = 'person:device:revoke'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Profiling>({
    on: profile,
    when: (s) => s.person.exists(),
    refuse: { reason: 'no such person', fix: 'Name a person the coop knows.' },
  }),
  rule<Profiling>({
    on: profile,
    when: (s) => s.person.eq(s.actor),
    refuse: { reason: 'a person edits their own profile alone', fix: 'Sign in as the person whose profile it is.' },
  }),
  rule<Forgetting>({
    on: forget,
    when: (s) => s.subject.exists(),
    refuse: { reason: 'the write erases nothing', fix: 'Name whose contact details to erase.' },
  }),
  rule<Forgetting>({
    on: forget,
    when: (s) => s.subject.eq(s.actor),
    refuse: { reason: 'a person erases their own contact details alone', fix: 'Sign in as the person whose details they are.' },
  }),
  // It erases `["contact"]` and restricts `[]`, as jsonb.
  rule({
    on: forget,
    sqlOnly: 'compares jsonb, which the builder has no term for: one JSON has many texts',
    refuse: { reason: 'a person erases their contact details alone', fix: 'Erase the class contact, and restrict nothing.' },
  }),
  rule<Enrolling>({
    on: enrol,
    when: (s) => s.address.eq(s.actor),
    refuse: { reason: 'a person enrols a device for their own address alone', fix: 'Sign in as the person the device is for.' },
  }),
  rule<Enrolling>({
    on: enrol,
    when: (s) => s.key.exists(),
    refuse: { reason: 'no such device is enrolled', fix: 'Enrol the device the payload names.' },
  }),
  rule<Enrolling>({
    on: enrol,
    when: (s) => s.holder.eq(s.actor).and(s.enrolledBy.eq(s.device)).and(s.enrolled.eq(s.today)),
    refuse: { reason: 'the write did not enrol the device, for its actor from their device on its day', fix: 'Enrol a new device from one of your own.' },
  }),
  rule<Revoking>({
    on: revoke,
    when: (s) => s.key.exists(),
    refuse: { reason: 'no such device is enrolled', fix: 'Name a device the coop holds.' },
  }),
  rule<Revoking>({
    on: revoke,
    when: (s) => s.holder.eq(s.actor),
    refuse: { reason: 'a person revokes their own devices alone', fix: 'Sign in as the person whose device it is.' },
  }),
  rule<Revoking>({
    on: revoke,
    when: (s) => s.revoked.eq(s.today),
    refuse: { reason: 'the write did not revoke the device on its day', fix: 'Revoke a device not yet revoked.' },
  }),
]
