import type { Columns, Guard } from '@cella/org-db'
import { carries, rules, type Accepting, type Carrying, type Erasing, type Linking, type Membered } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in membership's guards
// (`server/drivers/pg/`): the payload as `p`, the member it names as `m`, their
// invitation's acceptance as `i`, the link as `l`, the device an
// acceptance enrolled as `d`, and the notary's actor, device, command and
// verdict date. A column never null once its record is there, which a
// rule before it holds, compares with `=`.

const membered: Columns<Membered> = {
  named: { sql: 'p.address' },
  actor: { sql: 'cella.actor()' },
  address: { sql: 'm.address' },
  status: { sql: 'm.status', notNull: true },
  since: { sql: 'm.since' },
  shares: { sql: 'm.shares', notNull: true },
  invited: { sql: 'm.invited' },
  applied: { sql: 'm.applied' },
  suspended: { sql: 'm.suspended' },
  reinstated: { sql: 'm.reinstated' },
  exited: { sql: 'm.exited' },
  exit: { sql: 'm.exit' },
  act: { sql: "split_part(cella.action(), ':', 3)", notNull: true },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const erasing: Columns<Erasing> = {
  named: { sql: 'p.member' },
  actor: { sql: 'cella.actor()' },
  address: { sql: 'm.address' },
  status: { sql: 'm.status', notNull: true },
  subject: { sql: 'p.subject' },
  classes: { sql: 'coalesce(jsonb_array_length(p.erased), 0) + coalesce(jsonb_array_length(p.restricted), 0)', notNull: true },
  retained: { sql: '(SELECT count(*) FROM cella.retention)', notNull: true },
}

const linking: Columns<Linking> = {
  named: { sql: 'p.member' },
  actor: { sql: 'cella.actor()' },
  address: { sql: 'm.address' },
  status: { sql: 'm.status', notNull: true },
  invitation: { sql: 'i.member' },
  linked: { sql: 'l.member' },
  made: { sql: 'l.made' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const accepting: Columns<Accepting> = {
  named: { sql: 'p.member' },
  actor: { sql: 'cella.actor()' },
  status: { sql: 'm.status' },
  linked: { sql: 'l.member' },
  accepted: { sql: 'i.accepted' },
  enrolling: { sql: "encode(i.key, 'hex')" },
  key: { sql: 'p.key' },
  device: { sql: "encode(cella.device(), 'hex')" },
  holder: { sql: 'd.address' },
  enroller: { sql: 'd.enrolled_by' },
  enrolled: { sql: 'd.enrolled' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const carrying: Columns<Carrying> = {
  named: { sql: 'p.member' },
  actor: { sql: 'cella.actor()' },
  link: { sql: 'p.link' },
  linked: { sql: 'l.member' },
  made: { sql: 'l.made' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard membership registers, each from rules but the founding's,
// which reads only the log's head and is SQL's alone. Two judge invite,
// so each names its own: `membership.carries` an invitation's link,
// `carries`, and `membership.invites` every other rule.
export const guards = [
  {
    fn: 'membership.invites',
    on: ['membership:member:invite'],
    columns: membered,
    rules: rules.filter((r) => !carries.includes(r)),
  } satisfies Guard<Membered>,
  { fn: 'membership.applies', on: ['membership:member:apply'], columns: membered } satisfies Guard<Membered>,
  { fn: 'membership.admitted', on: ['membership:member:admit'], columns: membered } satisfies Guard<Membered>,
  {
    fn: 'membership.ends',
    on: ['membership:member:suspend', 'membership:member:reinstate', 'membership:member:exclude'],
    columns: membered,
  } satisfies Guard<Membered>,
  { fn: 'membership.withdraws', on: ['membership:member:withdraw'], columns: membered } satisfies Guard<Membered>,
  { fn: 'membership.erases', on: ['membership:member:erase'], columns: erasing } satisfies Guard<Erasing>,
  { fn: 'membership.links', on: ['membership:member:link'], columns: linking } satisfies Guard<Linking>,
  { fn: 'membership.accepts', on: ['membership:member:accept'], columns: accepting } satisfies Guard<Accepting>,
  { fn: 'membership.carries', on: ['membership:member:invite'], columns: carrying, rules: carries } satisfies Guard<Carrying>,
  {
    fn: 'membership.founds',
    sqlOnly: 'no term at all: membership\'s part of a founding is never a write of its own, so it is refused settled alone, whatever it carries',
  } satisfies Guard,
]
