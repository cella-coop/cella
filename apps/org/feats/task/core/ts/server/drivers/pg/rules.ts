import type { Columns, Guard } from '@cella/org-db'
import type { Filling, Posting, Reacting, Resolving } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in task's guards
// (`core/sql/007-comment.sql`): the comment as `c`, its parent as `r`, a
// mention of no one as `u`, the payload as `p`, and the notary's actor.

const posted: Columns<Posting> = {
  id: { sql: 'c.id' },
  above: { sql: 'r.parent' },
  unknown: { sql: 'u.person' },
  author: { sql: 'c.author' },
  task: { sql: 'c.task' },
  parent: { sql: 'c.parent' },
  text: { sql: 'c.text' },
  namedTask: { sql: 'p.task' },
  namedParent: { sql: 'p.parent' },
  namedText: { sql: 'p.text' },
  actor: { sql: 'cella.actor()' },
}

const resolved: Columns<Resolving> = {
  id: { sql: 'c.id' },
  parent: { sql: 'c.parent' },
}

// Whether the reaction is turned and is there compare with `=`, the
// payload's never null once the rule before holds it, and a circle's
// setting too: where it is null it is not `off`, unknown in SQL and
// unequal in TypeScript, and neither refuses.
const reacted: Columns<Reacting> = {
  id: { sql: 'c.id' },
  emoji: { sql: 'p.emoji' },
  reactions: { sql: 'circle.setting_of(c.circle, \'reactions\')', notNull: true },
  turned: { sql: 'p.turned', notNull: true },
  reacted: { sql: 'EXISTS (SELECT FROM task.reaction r WHERE r.comment = c.id AND r.person = cella.actor() AND r.emoji = p.emoji)', notNull: true },
}

// Where `task.fills` (`core/sql/008-fields.sql`) reads the task, `t`.
const filled: Columns<Filling> = {
  task: { sql: 't.id' },
}

// Every guard task registers: its comments' three and its fill's from
// rules, and its body's two, SQL's alone, as every body's are; a task's
// body has no guard of whether its saver reads it.
export const guards = [
  { fn: 'task.posts', on: ['task:comment:post'], columns: posted } satisfies Guard<Posting>,
  { fn: 'task.resolves', on: ['task:comment:resolve'], columns: resolved } satisfies Guard<Resolving>,
  { fn: 'task.reacts', on: ['task:comment:react'], columns: reacted } satisfies Guard<Reacting>,
  { fn: 'task.fills', on: ['task:task:fill'], columns: filled } satisfies Guard<Filling>,
  { fn: 'task.contributed', sqlOnly: 'authority: each contributor holds discuss in the record\'s circle, as the notary reads it' } satisfies Guard,
  { fn: 'task.based', sqlOnly: 'concurrency: the save merged the body the record held, read under its row\'s lock' } satisfies Guard,
]
