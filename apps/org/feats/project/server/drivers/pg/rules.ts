import type { Columns, Guard } from '@cella/org-db'
import type { Budgeting, Posting, Reacting, Resolving } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in project's guards (`server/drivers/pg/`):
// the project as `p` and the payload as `w` in `project.budgets`; the
// comment as `c`, the comment its parent is as `r` and the payload as `p`
// in its threads' guards, with the rule that set the circle's reactions
// as `s`; and the notary's actor. Each of a record's is
// null where the payload names none, so each compares with `IS NOT
// DISTINCT FROM`.

const budgeted: Columns<Budgeting> = {
  named: { sql: 'w.id' },
  id: { sql: 'p.id' },
  budget: { sql: 'cella.minor(p.budget)' },
  amount: { sql: 'w.cents' },
}

const posted: Columns<Posting> = {
  asked: { sql: 'p.comment' },
  comment: { sql: 'c.id' },
  author: { sql: 'c.author' },
  project: { sql: 'c.project' },
  parent: { sql: 'c.parent' },
  text: { sql: 'c.text' },
  above: { sql: 'r.parent' },
  named: { sql: 'p.project' },
  answers: { sql: 'p.parent' },
  wrote: { sql: 'p.text' },
  actor: { sql: 'cella.actor()' },
}

const resolved: Columns<Resolving> = {
  asked: { sql: 'p.comment' },
  comment: { sql: 'c.id' },
  parent: { sql: 'c.parent' },
}

const reacted: Columns<Reacting> = {
  asked: { sql: 'p.comment' },
  comment: { sql: 'c.id' },
  emoji: { sql: 'p.emoji' },
  circle: { sql: 'c.circle' },
  policy: { sql: 's.policy' },
  turned: { sql: 'p.turned' },
}

// Every guard project registers: its four from rules, and its body's
// two, SQL's alone, as every body's are, as core body's `bodyGuards`
// words them; project's body registers no guard on whether the saver
// reads it.
export const guards = [
  { fn: 'project.budgets', on: ['project:project:budget'], columns: budgeted } satisfies Guard<Budgeting>,
  { fn: 'project.posts', on: ['project:comment:post'], columns: posted } satisfies Guard<Posting>,
  { fn: 'project.resolves', on: ['project:comment:resolve'], columns: resolved } satisfies Guard<Resolving>,
  { fn: 'project.reacts', on: ['project:comment:react'], columns: reacted } satisfies Guard<Reacting>,
  { fn: 'project.contributed', sqlOnly: 'authority: each contributor holds discuss in the record\'s circle, as the notary reads it' },
  { fn: 'project.based', sqlOnly: 'concurrency: the save merged the body the record held, read under its row\'s lock' },
]
