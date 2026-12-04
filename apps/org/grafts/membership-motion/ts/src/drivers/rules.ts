import type { Columns, Guard } from '@cella/org-db'
import type {
  CircleAmending,
  CircleCreating,
  Carrying,
  Closing,
  Ending,
  RoleMaking,
  RoleSeating,
  RoleUnseating,
  Scoping,
  SeatAdding,
  SeatEnding,
} from '../models/rules.ts'

// Where each field a rule reads sits in membership-motion's guards
// (`sql/`): the payload as `p` or `payload`, the cited motion as `d`, the
// seat, circle or role the write left as `s`, `c` or `r`, and the
// notary's verdict date. Whether the cited motion has not carried is
// never null. A column never null once its record is there, which a rule
// before it holds, compares with `=`.

const uncarried = { sql: 'membership_motion.uncarried(payload ->> \'motion\')', notNull: true }
const motion = { sql: 'd.id' }
const today = { sql: 'cella.verdict_date()', notNull: true, type: 'date' } as const

const ending: Columns<Ending> = { uncarried, motion }

const seatAdding: Columns<SeatAdding> = { uncarried, motion, seat: { sql: 's.id' }, since: { sql: 's.since' }, until: { sql: 's.until' }, today }

const seatEnding: Columns<SeatEnding> = { uncarried, motion, seat: { sql: 's.id' }, until: { sql: 's.until' }, today }

const roleSeating: Columns<RoleSeating> = {
  uncarried, motion, seat: { sql: 's.id' }, role: { sql: 's.role' }, since: { sql: 's.since' }, until: { sql: 's.until' }, today,
}

const roleUnseating: Columns<RoleUnseating> = { uncarried, motion, seat: { sql: 's.id' }, role: { sql: 's.role' }, until: { sql: 's.until' }, today }

const circleCreating: Columns<CircleCreating> = { uncarried, motion, circle: { sql: 'c.id' }, assembly: { sql: 'c.assembly', notNull: true } }

const circleAmending: Columns<CircleAmending> = { motion, circle: { sql: 'c.id' } }

const carrying: Columns<Carrying> = { motion }

const roleMaking: Columns<RoleMaking> = { uncarried: { sql: 'membership_motion.uncarried(p.motion)', notNull: true }, motion, role: { sql: 'r.id' } }

const closing: Columns<Closing> = { uncarried, seat: { sql: 's.id' }, seated: { sql: 's.member' }, member: { sql: 'payload ->> \'member\'' } }

const scoping: Columns<Scoping> = {
  entries: { sql: 'x.n', notNull: true, type: 'number' },
  roots: { sql: 'x.roots', notNull: true, type: 'number' },
  form: { sql: 'f.id' },
  named: { sql: 'x.motion' },
  motion: { sql: 'm.id' },
  circle: { sql: 'm.circle', notNull: true },
  closed: { sql: 'm.closed' },
  root: { sql: 'r.id', notNull: true },
}

// Every guard membership-motion registers: those from rules, and those
// SQL's alone, each with why.
export const guards = [
  { fn: 'membership_motion.ends', on: ['membership:member:suspend', 'membership:member:reinstate', 'membership:member:exclude'], columns: ending } satisfies Guard<Ending>,
  { fn: 'membership_motion.seats', on: ['circle:seat:add'], columns: seatAdding } satisfies Guard<SeatAdding>,
  { fn: 'membership_motion.unseats', on: ['circle:seat:remove'], columns: seatEnding } satisfies Guard<SeatEnding>,
  { fn: 'membership_motion.seats_role', on: ['circle:role:seat'], columns: roleSeating } satisfies Guard<RoleSeating>,
  { fn: 'membership_motion.unseats_role', on: ['circle:role:unseat'], columns: roleUnseating } satisfies Guard<RoleUnseating>,
  { fn: 'membership_motion.creates', on: ['circle:circle:create'], columns: circleCreating } satisfies Guard<CircleCreating>,
  { fn: 'membership_motion.amends', on: ['circle:circle:amend'], columns: circleAmending } satisfies Guard<CircleAmending>,
  { fn: 'membership_motion.arranges', on: ['circle:circle:arrange'], columns: carrying } satisfies Guard<Carrying>,
  { fn: 'membership_motion.shows', on: ['circle:circle:show'], columns: carrying } satisfies Guard<Carrying>,
  { fn: 'membership_motion.hides', on: ['circle:circle:hide-item'], columns: carrying } satisfies Guard<Carrying>,
  { fn: 'membership_motion.enables', on: ['circle:circle:enable'], columns: carrying } satisfies Guard<Carrying>,
  { fn: 'membership_motion.installs', on: ['circle:circle:install'], columns: carrying } satisfies Guard<Carrying>,
  { fn: 'membership_motion.makes', on: ['circle:role:make'], columns: roleMaking } satisfies Guard<RoleMaking>,
  { fn: 'membership_motion.remakes', on: ['circle:role:amend'], columns: roleMaking } satisfies Guard<RoleMaking>,
  { fn: 'membership_motion.closes', on: ['membership:member:admit'], columns: closing } satisfies Guard<Closing>,
  { fn: 'membership_motion.founds', on: ['membership-motion:scope:found'], columns: scoping } satisfies Guard<Scoping>,
  {
    fn: 'membership_motion.admits',
    sqlOnly: 'it judges membership:member:admit, whose rules are closes\', and a command\'s rules are one list: that the cited motion is there and asks to admit this member with these shares, the latter over its actions, several records',
  } satisfies Guard,
  ...[
    'membership_motion.asks',
    'membership_motion.circle_asks',
    'membership_motion.role_asks',
    'membership_motion.amend_asks',
    'membership_motion.arrange_asks',
    'membership_motion.role_making_asks',
    'membership_motion.install_asks',
  ].map((fn) => ({
    fn,
    sqlOnly: 'several records: each of the motion\'s actions of its kinds, judged against the members, circles, roles or the coop as they stand; a SELECT over them, no SELECT CASE',
  }) satisfies Guard),
  {
    fn: 'membership_motion.mentions',
    sqlOnly: 'several records: each handle the message mentions, against the members; a SELECT over them, no SELECT CASE',
  } satisfies Guard,
  {
    fn: 'membership_motion.puts',
    sqlOnly: 'several records: the motion\'s actions, and the motion feat\'s guards on a proposal, each a call; a SELECT coalesce, no SELECT CASE',
  } satisfies Guard,
]
