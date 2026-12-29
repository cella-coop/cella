import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): every confluent
// write of a project, its milestones and its comments stands alone, so
// each item of a call stands alone; a call of budgets is set whole or not.
export const actions = {
  // a fact; a project's id is its slug, and a taken one is refused
  'project:project:create': confluent({ power: 'manage-project', atomic: false }),
  // appended, numbered under the project's lock
  'project:milestone:add': confluent({ power: 'manage-project', atomic: false }),
  // idempotent: the first completion's day stands
  'project:milestone:complete': confluent({ power: 'manage-project', atomic: false }),
  // sets the pot that shares spend; ordered against the shares, so it
  // never falls below what was shared from it; a call moves money between
  // pots, set whole or not
  'project:project:budget': ordered({ power: 'set-budget', amount: 'amount', atomic: true }),
  // hides the project and freezes it; archiving twice changes nothing
  'project:project:archive': confluent({ power: 'manage-project', atomic: false }),
  // a cosmetic setting, apart from what it manages; the last writer wins
  'project:project:icon': confluent({ power: 'manage-project', atomic: false }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'project:body:save': confluent({ power: 'discuss', atomic: true }),
  // a fact: comments are appended, each numbered by receipt
  'project:comment:post': confluent({ power: 'discuss', atomic: false }),
  // resolving a root or reopening it is a register: the last writer wins
  'project:comment:resolve': confluent({ power: 'discuss', atomic: false }),
  // a toggle: one reaction per comment, person and emoji, the last writer wins
  'project:comment:react': confluent({ power: 'discuss', atomic: false }),
} satisfies Commands
