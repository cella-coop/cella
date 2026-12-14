import type { Columns, Guard } from '@cella/org-db'
import type { Adopting, Casting, Considering, Copying } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in motion-proposal's guards (`server/drivers/pg/`):
// the payload as `x`, the motion as `m` or `d`, and the notary's actor and
// verdict date. A column never null once its record is there, which a
// rule before it holds, compares with `=`. So do the revision the payload
// names, which `weigh_flaw` refuses where it names none, and the day it
// names, which the rule before refuses where it names none.

const considering: Columns<Considering> = {
  motion: { sql: 'm.id' },
  closed: { sql: 'm.closed' },
  considered: { sql: 'x.considered', notNull: true },
  consideration: { sql: 'c.motion' },
  weighed: { sql: 'c.revision', notNull: true },
  on: { sql: 'c.considered', notNull: true },
  held: { sql: 'c.circle', notNull: true },
  revision: { sql: 'x.revision', notNull: true },
  dated: { sql: 'x.considered::date', notNull: true },
  named: { sql: 'x.circle' },
  circle: { sql: 'm.circle', notNull: true },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const adopting: Columns<Adopting> = {
  motion: { sql: 'm.id' },
  choice: { sql: 'k.motion' },
  chosen: { sql: 'a.proposal' },
  chosenAt: { sql: 'a.revision' },
  adopted: { sql: 'c.motion' },
  adopts: { sql: 'c.revision' },
  proposal: { sql: 'x.proposal' },
  revision: { sql: 'x.revision' },
}

const casting: Columns<Casting> = {
  motion: { sql: 'd.id', notNull: true },
  closed: { sql: 'd.closed' },
  circle: { sql: 'd.circle', notNull: true },
  choice: { sql: 'c.motion' },
  member: { sql: 'x.member' },
  actor: { sql: 'cella.actor()' },
  secret: { sql: 'motion.secret(d.id)', notNull: true },
  committed: { sql: 'x.committed', notNull: true },
  ballot: { sql: 'b.receipt' },
  cast: { sql: 'b.motion', notNull: true },
  voter: { sql: 'b.member', notNull: true },
  at: { sql: 'b.at', notNull: true },
  held: { sql: 'b.circle', notNull: true },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const copying: Columns<Copying> = {
  policy: { sql: 'c.policy' },
  adopted: { sql: 'c.adopted' },
  from: { sql: 'c."from"' },
  circle: { sql: 'c.circle' },
  method: { sql: 'c.method' },
  credits: { sql: 'c.credits' },
  applies: { sql: 'p.applies' },
  owner: { sql: 'p.circle' },
  marked: { sql: 'btrim(motion_proposal.marked_by(c.policy) ->> \'choice_method\')' },
  markedCredits: { sql: 'CASE WHEN c.method = \'quadratic\' THEN (motion_proposal.marked_by(c.policy) ->> \'choice_credits\')::integer END' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard motion-proposal registers: its four from rules, and five
// SQL's alone.
export const guards = [
  { fn: 'motion_proposal.considers', on: ['motion-proposal:proposal:consider'], columns: considering } satisfies Guard<Considering>,
  { fn: 'motion_proposal.adopts', on: ['proposal:proposal:adopt'], columns: adopting } satisfies Guard<Adopting>,
  { fn: 'motion_proposal.casts', on: ['motion-proposal:ballot:cast'], columns: casting } satisfies Guard<Casting>,
  { fn: 'motion_proposal.copies', on: ['motion-proposal:choices:adopt'], columns: copying } satisfies Guard<Copying>,
  {
    fn: 'motion_proposal.asks',
    sqlOnly: 'several records: the motion\'s proposal actions, each judged by weigh_flaw over the proposal, its revisions and the motions weighing it; a SELECT over them, no SELECT CASE, on every command that puts a motion',
  } satisfies Guard,
  {
    fn: 'motion_proposal.chooses',
    sqlOnly: 'several records: the motion\'s choice and proposal actions, counted; on every command that puts a motion',
  } satisfies Guard,
  {
    fn: 'motion_proposal.withdraws',
    sqlOnly: 'several records: the open motions weighing the proposal; a SELECT of the first, no SELECT CASE',
  } satisfies Guard,
  {
    fn: 'motion_proposal.stands',
    sqlOnly: 'several records: a stance against its member\'s latest ballot, which its WHERE compares, not its WHENs',
  } satisfies Guard,
  {
    fn: 'motion_proposal.spends',
    sqlOnly: 'several records: a quadratic ballot\'s votes, squared and summed, against the voice credits its circle\'s policy grants; no SELECT CASE',
  } satisfies Guard,
]
