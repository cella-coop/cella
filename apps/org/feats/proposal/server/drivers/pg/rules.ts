import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Commented, Proposed } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in proposal's guards
// (`server/drivers/pg/003-guards.sql`): the payload as `x`, the proposal as `p`,
// a draft's drafter or an added author among its authors as `a`, its
// joint author among the circles as `c`, the revision the payload names
// as `r` and the one before it as `b`, the person an author adds as `q`,
// and the notary's actor and verdict date. A column never null once its
// record is there, which a rule before it holds, compares with `=`; so do
// the days a proposal opened and ended, which its CHECKs hold are there
// in each state a rule reads them in, and the hashes of a revision and
// the one before it: where there is none before, it equals no hash,
// unknown in SQL and unequal in TypeScript, and neither refuses.
const columns: Columns<Proposed> = {
  id: { sql: 'p.id' },
  state: { sql: 'p.state', notNull: true },
  created: { sql: 'p.created', notNull: true },
  circle: { sql: 'p.circle', notNull: true },
  joint: { sql: 'p.joint' },
  opened: { sql: 'p.opened', notNull: true },
  ended: { sql: 'p.ended', notNull: true },
  motion: { sql: 'p.motion' },
  adopted: { sql: 'p.adopted' },
  inCircle: { sql: 'x.circle' },
  byJoint: { sql: 'x.joint' },
  revision: { sql: 'x.revision' },
  hash: { sql: 'x.hash' },
  opens: { sql: 'x.opened', notNull: true },
  ends: { sql: 'x.ended', notNull: true },
  joins: { sql: 'x.joined' },
  byMotion: { sql: 'x.motion' },
  adopts: { sql: 'x.adopted' },
  drafter: { sql: 'a.person' },
  circled: { sql: 'c.id' },
  saved: { sql: 'r.n' },
  savedHash: { sql: "encode(r.hash, 'hex')" },
  revised: { sql: 'r.revised', notNull: true },
  text: { sql: 'r.hash', notNull: true },
  prior: { sql: 'b.hash', notNull: true },
  revisions: { from: 'proposal.revision r WHERE r.proposal = p.id', fields: { n: 'r.n' } },
  known: { sql: 'q.address' },
  added: { sql: 'a.joined' },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Where each field a thread's rule reads sits in its guards
// (`server/drivers/pg/006-comments.sql`): the payload as `p`, the comment as `c`,
// the comment it replies to as `r`, the first stranger it mentions as
// `u`, and the notary's actor. Whether the comment's circle has reactions
// off compares with `=`: where it has no such setting, it is no `off`,
// unknown in SQL and unequal in TypeScript, and neither refuses.
const threaded: Columns<Commented> = {
  comment: { sql: 'c.id' },
  grandparent: { sql: 'r.parent' },
  stranger: { sql: 'u.person' },
  author: { sql: 'c.author' },
  proposal: { sql: 'c.proposal' },
  parent: { sql: 'c.parent' },
  text: { sql: 'c.text' },
  named: { sql: 'p.proposal' },
  namedParent: { sql: 'p.parent' },
  namedText: { sql: 'p.text' },
  emoji: { sql: 'p.emoji' },
  turned: { sql: 'p.turned', notNull: true },
  reacted: { sql: 'EXISTS (SELECT FROM proposal.reaction r WHERE r.comment = c.id AND r.person = cella.actor() AND r.emoji = p.emoji)', notNull: true },
  reactions: { sql: "circle.setting_of(c.circle, 'reactions')", notNull: true },
  actor: { sql: 'cella.actor()' },
}

// Every guard proposal registers: its seven from rules, its thread's
// three from rules, and its body's three, SQL's alone, as every body's
// are.
export const guards = [
  { fn: 'proposal.drafts', on: ['proposal:proposal:draft'], columns } satisfies Guard<Proposed>,
  { fn: 'proposal.edits', on: ['proposal:body:save'], columns } satisfies Guard<Proposed>,
  { fn: 'proposal.revises', on: ['proposal:proposal:revise'], columns } satisfies Guard<Proposed>,
  { fn: 'proposal.publishes', on: ['proposal:proposal:publish'], columns } satisfies Guard<Proposed>,
  { fn: 'proposal.withdraws', on: ['proposal:proposal:withdraw'], columns } satisfies Guard<Proposed>,
  { fn: 'proposal.adds', on: ['proposal:author:add'], columns } satisfies Guard<Proposed>,
  { fn: 'proposal.adopts', on: ['proposal:proposal:adopt'], columns } satisfies Guard<Proposed>,
  { fn: 'proposal.posts', on: ['proposal:comment:post'], columns: threaded } satisfies Guard<Commented>,
  { fn: 'proposal.resolves', on: ['proposal:comment:resolve'], columns: threaded } satisfies Guard<Commented>,
  { fn: 'proposal.reacts', on: ['proposal:comment:react'], columns: threaded } satisfies Guard<Commented>,
  ...bodyGuards('proposal'),
]
