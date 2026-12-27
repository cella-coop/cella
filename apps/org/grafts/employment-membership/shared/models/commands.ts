import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a fact, once to a worker: two openings of one candidacy cannot both
  // stand, whichever comes first, and two workers' commute. The worker's
  // own, on their application, by their right to apply; each candidacy
  // of a call opened alone
  'employment-membership:candidacy:open': confluent({ power: 'apply-membership', atomic: false }),
} satisfies Commands
