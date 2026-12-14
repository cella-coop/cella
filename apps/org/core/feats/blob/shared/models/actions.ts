import { confluent, type Actions } from '@cella/org-actions'

export const actions = {
  // a fact, a blob attached once; two attached commute. It needs the
  // power the record's own feat names in its attachments socket, over the
  // record's circle (architecture.md, "Attachments").
  'blob:attachment:attach': confluent({ check: 'host' }),
} satisfies Actions
