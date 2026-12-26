import type { Columns, Guard } from '@cella/org-db'
import {
  adopts,
  authored,
  balloted,
  carried,
  cites,
  closes,
  decidesBy,
  ends,
  mandated,
  onRoll,
  ownStance,
  posts,
  proposes,
  seals,
  sits,
  type Adopting,
  type Authoring,
  type Balloting,
  type Carrying,
  type Citing,
  type Closing,
  type Deciding,
  type Ending,
  type Mandating,
  type Posting,
  type Proposing,
  type Rolled,
  type Sealing,
  type Standing,
} from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in motion's guards (`server/drivers/pg/`):
// the payload as `p`, the motion as `d`, its action as `m`, the policy as
// `r`, and the notary's actor and verdict date. A column never null once
// its record is there, which a rule before it holds, compares with `=`.

const closing: Columns<Closing> = {
  which: { sql: 'p.id' },
  id: { sql: 'd.id' },
  closed: { sql: 'd.closed', type: 'date' },
  deadline: { sql: 'd.deadline', type: 'date' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// The author's kind is its grantee's, `g`, which its foreign key holds.
const authoring: Columns<Authoring> = {
  which: { sql: 'p.motion' },
  id: { sql: 'd.id' },
  author: { sql: 'd.author', notNull: true },
  named: { sql: 'p.author' },
  circle: { sql: 'd.circle', notNull: true },
  kind: { sql: 'g.kind', notNull: true },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// The motion's actions are its rows in `motion.action`; the payload's,
// as many as it lists.
const proposing: Columns<Proposing> = {
  which: { sql: 'p.id' },
  id: { sql: 'd.id' },
  proposed: { sql: 'd.proposed', type: 'date' },
  closed: { sql: 'd.closed' },
  deadline: { sql: 'd.deadline', type: 'date' },
  actions: { from: 'motion.action m WHERE m.motion = d.id', fields: { n: 'm.n' } },
  named: { sql: 'jsonb_array_length(coalesce(p.actions, \'[]\'))', notNull: true, type: 'number' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const balloting: Columns<Balloting> = {
  id: { sql: 'd.id' },
  ballot: { sql: 'd.ballot' },
  named: { sql: 'p.ballot' },
}

// The policy that made the motion's procedure, `r`.
const deciding: Columns<Deciding> = {
  procedure: { sql: 'o.id', notNull: true },
  applies: { sql: 'r.applies', type: 'date' },
  ends: { sql: 'r.ends', type: 'date' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// The motion's circle and method, `d`.
const citing: Columns<Citing> = {
  which: { sql: 'p.motion' },
  id: { sql: 'd.id' },
  closed: { sql: 'd.closed' },
  circle: { sql: 'd.circle' },
  method: { sql: 'd.method' },
}

// What `motion.sits` reads, the op the notary judges, and the entry
// that carried the last of the motion's actions it carries out, `e`.
const carrying: Columns<Carrying> = {
  ...citing,
  op: { sql: 'cella.action()', notNull: true },
  carrier: { sql: 'e.n' },
}

// The cited write's power, `c`, of `motion.cites`, and the circle it
// concerns, `a`.
const mandating: Columns<Mandating> = {
  which: { sql: 'payload ->> \'motion\'' },
  id: { sql: 'd.id' },
  circle: { sql: 'd.circle' },
  power: { sql: 'c.power', notNull: true },
  op: { sql: 'c.op', notNull: true },
  about: { sql: 'a.about' },
}

const standing: Columns<Standing> = {
  member: { sql: 'p.member' },
  actor: { sql: 'cella.actor()' },
}

// The member's row on the roll, `r`, and why their seat in the motion's
// circle does not count that day.
const rolled: Columns<Rolled> = {
  roll: { sql: 'r.member' },
  motion: { sql: 'p.motion' },
  circle: { sql: 'd.circle' },
  unseated: { sql: 'circle_person.unseated(p.member, d.circle, cella.verdict_date())' },
}

const sealing: Columns<Sealing> = {
  motion: { sql: 'p.motion' },
  secret: { sql: 'motion.secret(p.motion)', notNull: true },
  committed: { sql: 'p.committed', notNull: true },
}

// The message, `m`, by its receipt.
const posting: Columns<Posting> = {
  numbered: { sql: 'p.message' },
  message: { sql: 'm.receipt' },
  member: { sql: 'm.member' },
  motion: { sql: 'm.motion' },
  reply: { sql: 'm.reply' },
  named: { sql: 'p.motion' },
  replying: { sql: 'p.reply' },
  actor: { sql: 'cella.actor()' },
}

// The day the action names a policy to apply, or the verdict date,
// whichever is later.
const starts = 'greatest(coalesce((m.args ->> \'from\')::date, cella.verdict_date()), cella.verdict_date())'

const adopting: Columns<Adopting> = {
  which: { sql: 'p.motion' },
  numbered: { sql: 'p.n', type: 'number' },
  id: { sql: 'd.id', notNull: true },
  circle: { sql: 'd.circle', notNull: true },
  step: { sql: 'm.n', notNull: true },
  action: { sql: 'm.kind' },
  asked: { sql: 'm.args ->> \'kind\'', notNull: true },
  worded: { sql: 'policy.hash(m.args ->> \'wording\', m.args ->> \'friendly\')', notNull: true },
  starts: { sql: starts, notNull: true, type: 'date' },
  until: { sql: '(m.args ->> \'until\')::date', type: 'date' },
  protects: { sql: 'm.args ->> \'protected\'' },
  defaults: { sql: 'nullif(m.args ->> \'takes\', \'\')' },
  replacing: { sql: 'm.args ->> \'replaces\'' },
  policy: { sql: 'r.id' },
  of: { sql: 'r.circle', notNull: true },
  kind: { sql: 'r.kind', notNull: true },
  motion: { sql: 'r.motion', notNull: true },
  number: { sql: 'r.n', notNull: true },
  hash: { sql: 'r.hash', notNull: true },
  hex: { sql: 'encode(r.hash, \'hex\')' },
  adopted: { sql: 'r.adopted', notNull: true },
  applies: { sql: 'r.applies', notNull: true },
  ends: { sql: 'r.ends' },
  replaces: { sql: 'r.replaces' },
  protected: { sql: 'r.protected' },
  takes: { sql: 'r.takes' },
  named: { sql: 'p.policy' },
  committed: { sql: 'p.hash' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
  replacement: { sql: `motion.replacement_flaw(d.circle, m.args ->> 'kind', nullif(m.args ->> 'replaces', ''), ${starts}, d.id || '/' || m.n)` },
  defaulted: { sql: 'policy.takes_flaw(r.takes, r.kind, m.args ->> \'wording\', m.args ->> \'friendly\', r.protected)' },
  protection: { sql: 'motion.protection_flaw(r.replaces, d.id)' },
}

const ending: Columns<Ending> = {
  which: { sql: 'p.motion' },
  numbered: { sql: 'p.n', type: 'number' },
  id: { sql: 'd.id' },
  circle: { sql: 'd.circle', notNull: true },
  action: { sql: 'm.kind' },
  cite: { sql: 'd.id || \'/\' || m.n', notNull: true },
  policy: { sql: 'r.id' },
  of: { sql: 'r.circle', notNull: true },
  ends: { sql: 'r.ends' },
  endedBy: { sql: 'r.ended_by' },
  named: { sql: 'p.policy' },
  dated: { sql: 'p.ends' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
  stamp: { sql: 'to_char(cella.verdict_date(), \'YYYY-MM-DD\')', notNull: true },
  protection: { sql: 'motion.protection_flaw(r.id, d.id)' },
}

// Core's guards on a policy's adoption and end, which this feat attaches
// to its own writes (`010-circle.sql`): their SQL is core's, each over
// the mandates, rights and values a policy grants.
const cores = [
  { fn: 'circle_policy.grants', sqlOnly: 'core\'s, which motion attaches: several records, the mandate, right and values the adopted policy grants and what the one it replaces granted' },
  { fn: 'circle_policy.revokes', sqlOnly: 'core\'s, which motion attaches: several records, the mandate, right and values the ended policy granted, revoked the day it ends' },
  { fn: 'circle_policy.sovereign', sqlOnly: 'core\'s, which motion attaches: several records, the assembly\'s collective adopt-policy mandates in force' },
  { fn: 'circle.narrows', sqlOnly: 'core\'s, which motion attaches: several records, every standing mandate\'s chain, by circle.overreach' },
]

// Every guard motion registers: those from rules, each with the columns
// its rules read, and those SQL alone writes. `motion.carried` and
// `motion.mandated` judge every write `motion.cites` lists, which grafts
// add to; motion's own are its adoption and ending of a policy. Several
// judge one command, so each from rules names its own rules.
export const guards = [
  { fn: 'motion.closes', on: ['motion:motion:close'], columns: closing, rules: closes } satisfies Guard<Closing>,
  { fn: 'motion.authored', on: ['motion:motion:propose'], columns: authoring, rules: authored } satisfies Guard<Authoring>,
  { fn: 'motion.proposes', on: ['motion:motion:propose'], columns: proposing, rules: proposes } satisfies Guard<Proposing>,
  { fn: 'motion.balloted', on: ['motion:motion:propose'], columns: balloting, rules: balloted } satisfies Guard<Balloting>,
  { fn: 'motion.decides_by', on: ['motion:motion:propose'], columns: deciding, rules: decidesBy } satisfies Guard<Deciding>,
  { fn: 'motion.sits', on: ['motion:motion:propose', 'motion:motion:close', 'motion:message:post'], columns: citing, rules: sits } satisfies Guard<Citing>,
  { fn: 'motion.own_stance', on: ['motion:motion:vote'], columns: standing, rules: ownStance } satisfies Guard<Standing>,
  { fn: 'motion.on_roll', on: ['motion:motion:vote'], columns: rolled, rules: onRoll } satisfies Guard<Rolled>,
  { fn: 'motion.seals', on: ['motion:motion:vote'], columns: sealing, rules: seals } satisfies Guard<Sealing>,
  { fn: 'motion.posts', on: ['motion:message:post'], columns: posting, rules: posts } satisfies Guard<Posting>,
  { fn: 'motion.carried', on: cites, columns: carrying, rules: carried } satisfies Guard<Carrying>,
  { fn: 'motion.mandated', on: cites, columns: mandating, rules: mandated } satisfies Guard<Mandating>,
  { fn: 'motion.adopts', on: ['motion:policy:adopt'], columns: adopting, rules: adopts } satisfies Guard<Adopting>,
  { fn: 'motion.ends', on: ['motion:policy:end'], columns: ending, rules: ends } satisfies Guard<Ending>,
  { fn: 'motion.offers', sqlOnly: 'several records: the options the motion offers, the option each of its actions names and each file an option names against blob\'s attachments, by blob.stored' },
  { fn: 'motion.casts', sqlOnly: 'several records: the motion\'s options counted, its roll by motion.on_roll, the ballot kept against its payload, and its ranks against the options by motion.ballot_flaw' },
  { fn: 'motion.stands', sqlOnly: 'several records: a stance on a motion of options against its member\'s latest ballot, by motion.ballot_stance, which its WHERE compares, not its WHENs' },
  { fn: 'motion.chose', sqlOnly: 'several records: the cited motion\'s actions of the kinds the write carries out, against the option it chose, by motion.chosen' },
  { fn: 'motion.asks', sqlOnly: 'several records: each policy and each end the motion carries, against the policies in force, their procedures and their defaults' },
  { fn: 'motion.empowers', sqlOnly: 'authority: the motion\'s circle holds a collective mandate for every action it carries, scoped to cover the circle each concerns, as circle.holds reads it' },
  { fn: 'motion.requires', sqlOnly: 'several records: the procedure every action the motion carries requires, by motion.requirements' },
  { fn: 'motion.circle_asks', sqlOnly: 'several records: each mandate, right and rule the motion carries, against the circles, mandates and rules standing' },
  { fn: 'motion.fixed', sqlOnly: 'several records: the motion\'s roll against those its procedure calls, by motion.called' },
  { fn: 'motion.counted_roll', sqlOnly: 'several records: those counted at the close against the roll whose seats count, by circle_person.counts' },
  { fn: 'motion.consulted', sqlOnly: 'several records: the messages on the motion from a seat in the circle its procedure consults' },
  { fn: 'motion.passes_down', sqlOnly: 'several records: the procedure a granted mandate asks against those its chain of mandates asks' },
  { fn: 'motion.leaves_default', sqlOnly: 'several records: every circle whose procedure, followed down the register\'s replacements, the ended policy makes, by motion.defaults_to' },
  { fn: 'motion.keeps_default', sqlOnly: 'several records: every circle whose procedure, followed down the register\'s replacements, the procedure policy adopted with an until replaces, by motion.defaults_to' },
  { fn: 'motion.operated', sqlOnly: 'authority: an agent\'s stance or cited action against what its operator gives it, the roll, the seats, the roles and the operator core keeps' },
  { fn: 'motion.founds', sqlOnly: 'no term at all: motion\'s part of a founding is never a write of its own, so it is refused settled alone, whatever it carries' },
  ...cores,
]
