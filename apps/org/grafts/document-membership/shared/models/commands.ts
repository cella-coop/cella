import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a fact a person states of themselves; marking a version read again
  // changes nothing; each version of a call marked alone
  'document-membership:version:read': confluent({ power: 'mark-read', atomic: false }),
} satisfies Commands
