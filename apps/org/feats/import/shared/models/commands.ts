import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): two records commute,
// each its own; a body is saved one at a time, all or nothing.
export const actions = {
  // the record of an import, the importer's own: a fact, and two commute
  'import:run:record': confluent({ power: 'record-import', atomic: false }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'import:body:save': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
