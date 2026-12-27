import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): two uploads commute,
// each its own; a body is saved one at a time, all or nothing.
export const actions = {
  // a new file is a fact, the uploader's own; two uploads commute
  'file:file:upload': confluent({ power: 'upload-file', atomic: false }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'file:body:save': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
