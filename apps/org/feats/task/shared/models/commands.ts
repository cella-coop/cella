import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): every write of a
// task's registers and its comments is confluent, so each item of a call
// stands alone.
export const actions = {
  // a fact, numbered by the server until rung 2 gives devices ids of their own
  'task:task:create': confluent({ power: 'edit-task', atomic: false }),
  // the status is a register: the last writer wins
  'task:task:move': confluent({ power: 'edit-task', atomic: false }),
  // the status register, set done with its day; the last writer wins
  'task:task:complete': confluent({ power: 'edit-task', atomic: false }),
  // the priority and the due day are registers: the last writer wins
  'task:task:set': confluent({ power: 'edit-task', atomic: false }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'task:body:save': confluent({ power: 'discuss', atomic: true }),
  // a fact: comments are appended, each numbered by receipt
  'task:comment:post': confluent({ power: 'discuss', atomic: false }),
  // resolving a root or reopening it is a register: the last writer wins
  'task:comment:resolve': confluent({ power: 'discuss', atomic: false }),
  // a toggle: one reaction per comment, person and emoji, the last writer wins
  'task:comment:react': confluent({ power: 'discuss', atomic: false }),
} satisfies Commands
