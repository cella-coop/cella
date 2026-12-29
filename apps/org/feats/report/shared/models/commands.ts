import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a member's own report, by their right; the last save wins; each
  // report saved stands alone
  'report:report:save': confluent({ power: 'save-report', atomic: false }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it;
  // report:report:save already takes the verb save, so the body's is its own
  'report:body:save-body': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
