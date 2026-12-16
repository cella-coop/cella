import { confluent, type Actions } from '@cella/org-actions'

// Each command's label, and whether a call of several items stands or
// falls together (architecture.md, "Plural calls").
export const actions = {
  // the filing is a register: the last writer wins; a task is in one
  // project; each task of a call filed alone
  'project-task:task:file': confluent({ power: 'edit-task', atomic: false }),
} satisfies Actions

export interface File {
  task: string
  project: string
  milestone?: number
}
