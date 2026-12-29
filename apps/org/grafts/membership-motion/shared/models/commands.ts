import { ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // the founding, the log's first entry, before any policy grants a
  // power; a coop is founded once, so a call of it is all or nothing
  'membership-motion:scope:found': ordered({ check: 'first', atomic: true }),
} satisfies Commands
