import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // the last writer wins; a project is for one contact; each project of
  // a call linked alone
  'contact-project:project:link': confluent({ power: 'manage-project', atomic: false }),
} satisfies Commands

export interface Link {
  project: string
  contact: string
}
