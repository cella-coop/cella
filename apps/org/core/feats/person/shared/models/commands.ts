import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): a person's fields,
// a disclosure, an erasure, an enrolment and a revocation are each their
// own, so one refused keeps none of the others from standing; the
// founders stand or fall together.
export const actions = {
  // a person's own fields
  'person:person:profile': confluent({ power: 'keep-profile', atomic: false }),
  // a person's own setting: whether open books' disclosure rule binds
  // their own figures; no mandate, motion or role sets it for them
  'person:person:disclose': confluent({ power: 'keep-profile', atomic: false }),
  // erasure wins over every update; a person's own contact details
  'person:person:forget': ordered({ power: 'keep-profile', atomic: false }),
  // ordered against revoke: a stolen key must not enrol a device
  // that survives its own revocation; the person's own
  'person:device:enrol': ordered({ power: 'keep-devices', atomic: false }),
  // ordered against that device's writes; the person's own
  'person:device:revoke': ordered({ power: 'keep-devices', atomic: false }),
  // the founders as persons with their first devices, the founding's
  // part of person's: the log's first entry, before any policy grants a
  // power, all or nothing as the founding is
  'person:person:found': ordered({ check: 'first', atomic: true }),
} satisfies Commands
