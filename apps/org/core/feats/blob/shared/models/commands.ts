import { confluent, type Commands } from '@cella/org-commands'

// Its command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): each attachment is
// its own, as two uploads are.
export const actions = {
  // a fact, a blob attached once; two attached commute. It needs the
  // power the record's own feat names in its attachments socket, over the
  // record's circle (architecture/plugins.md, "Attachments").
  'blob:attachment:attach': confluent({ check: 'host', atomic: false }),
} satisfies Commands
