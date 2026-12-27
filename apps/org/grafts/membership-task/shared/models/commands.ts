import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // the assignee is a register: the last writer wins; none unassigns;
  // each task of a call assigned alone
  'membership-task:task:assign': confluent({ power: 'edit-task', atomic: false }),
} satisfies Commands

export interface Assign {
  task: string
  // An active member's address, or null to unassign.
  member: string | null
}
