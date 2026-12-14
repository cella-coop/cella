import { confluent, ordered, type Actions } from '@cella/org-actions'

// Each command's label, and whether a call of several items stands or
// falls together (architecture.md, "Plural calls"): a person's fields,
// an erasure, an enrolment and a revocation are each their own, so one
// refused keeps none of the others from standing.
export const actions = {
  // a person's own fields
  'person:person:profile': confluent({ power: 'keep-profile', atomic: false }),
  // erasure wins over every update; a person's own contact details
  'person:person:forget': ordered({ power: 'keep-profile', atomic: false }),
  // ordered against revoke: a stolen key must not enrol a device
  // that survives its own revocation; the person's own
  'person:device:enrol': ordered({ power: 'keep-devices', atomic: false }),
  // ordered against that device's writes; the person's own
  'person:device:revoke': ordered({ power: 'keep-devices', atomic: false }),
} satisfies Actions
