import type { Columns, Guard } from '@cella/org-db'
import {
  admits,
  closes,
  type Admitting,
  type CircleAmending,
  type CircleCreating,
  type Closing,
  type Ending,
  type FeatureEnabling,
  type GroupShowing,
  type Installing,
  type ItemHiding,
  type LayoutArranging,
  type RoleAmending,
  type RoleMaking,
  type RoleSeating,
  type RoleUnseating,
  type Scoping,
  type SeatAdding,
  type SeatEnding,
} from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in membership-motion's guards
// (`server/drivers/pg/`): the payload as `p` or `payload`, the cited motion as `d`, the
// seat, circle or role the write left as `s`, `c` or `r`, and the
// notary's verdict date. Whether the cited motion has not carried is
// never null. A column never null once its record is there, which a rule
// before it holds, compares with `=`. A field only a rule's words read,
// such as the flaw a reading function finds, is the expression its
// guard says.

const uncarried = { sql: 'membership_motion.uncarried(payload ->> \'motion\')', notNull: true }
const motion = { sql: 'd.id' }
const which = { sql: 'p.motion' }
const today = { sql: 'cella.verdict_date()', notNull: true, type: 'date' } as const
const numbered = { sql: 'p.seat' }

const ending: Columns<Ending> = { uncarried, motion, which, verb: { sql: 'split_part(cella.action(), \':\', 3)', notNull: true } }

const seatAdding: Columns<SeatAdding> = {
  uncarried,
  motion,
  which,
  numbered,
  seat: { sql: 's.id' },
  since: { sql: 's.since' },
  until: { sql: 's.until' },
  today,
  circle: { sql: 's.circle' },
  place: { sql: 's.circle || coalesce(\' as \' || s.role, \'\')' },
  unseated: { sql: 'circle_person.unseated(s.member, s.circle, cella.verdict_date())' },
}

const seatEnding: Columns<SeatEnding> = {
  uncarried, motion, which, numbered, seat: { sql: 's.id' }, until: { sql: 's.until' }, today, within: { sql: 'p.circle' }, circle: { sql: 's.circle' },
}

const roleSeating: Columns<RoleSeating> = {
  uncarried,
  motion,
  which,
  numbered,
  seat: { sql: 's.id' },
  role: { sql: 's.role' },
  since: { sql: 's.since' },
  until: { sql: 's.until' },
  today,
  circle: { sql: 's.circle' },
  flaw: { sql: 'membership_motion.role_terms(\'seat-role\', s.circle, s.role, false, s.id)' },
}

const roleUnseating: Columns<RoleUnseating> = {
  uncarried,
  motion,
  which,
  seat: { sql: 's.id' },
  role: { sql: 's.role' },
  until: { sql: 's.until' },
  today,
  named: { sql: 'p.role' },
  within: { sql: 'p.circle' },
  circle: { sql: 's.circle' },
}

const circleCreating: Columns<CircleCreating> = {
  uncarried, motion, which, named: { sql: 'p.circle' }, circle: { sql: 'c.id' }, name: { sql: 'c.name' }, assembly: { sql: 'c.assembly', notNull: true }, today,
}

const circleAmending: Columns<CircleAmending> = {
  motion,
  which,
  named: { sql: 'p.circle' },
  circle: { sql: 'c.id' },
  terms: { sql: 'p.terms' },
  flaw: { sql: 'membership_motion.amend_terms(c.id, p.terms, p.was)' },
}

// An admission's payload is `p`; a layout's, a row's and an install's,
// `payload`, read where it is said.
const admitting: Columns<Admitting> = { motion, which, shares: { sql: 'p.shares' } }

const cites = { motion, which: { sql: 'payload ->> \'motion\'' } }
const subject = { sql: 'payload ->> \'circle\'' }
const arrangeFlaw = { sql: 'membership_motion.arrange_flaw(d.circle, payload ->> \'circle\')' }
const said = (field: string) => ({ sql: `payload ->> '${field}'` })

const layoutArranging: Columns<LayoutArranging> = { ...cites, subject, flaw: arrangeFlaw, features: said('features') }
const groupShowing: Columns<GroupShowing> = { ...cites, subject, flaw: arrangeFlaw, group: said('group') }
const itemHiding: Columns<ItemHiding> = { ...cites, subject, flaw: arrangeFlaw, item: said('item') }
const featureEnabling: Columns<FeatureEnabling> = { ...cites, subject, flaw: arrangeFlaw, feature: said('feature') }
const installing: Columns<Installing> = { ...cites, names: said('names'), flaw: { sql: 'membership_motion.install_root_flaw(d.circle)' } }

const roleCited = { uncarried: { sql: 'membership_motion.uncarried(p.motion)', notNull: true }, motion, which, named: { sql: 'p.role' }, role: { sql: 'r.id' } }

const roleMaking: Columns<RoleMaking> = {
  ...roleCited,
  circle: { sql: 'r.circle' },
  name: { sql: 'r.name' },
  flaw: { sql: 'membership_motion.make_terms(d.id, m.n, m.args, r.id)' },
}

const roleAmending: Columns<RoleAmending> = { ...roleCited, terms: { sql: 'p.terms' }, flaw: { sql: 'membership_motion.remake_terms(r.id, p.terms, p.was)' } }

const closing: Columns<Closing> = {
  uncarried,
  seat: { sql: 's.id' },
  seated: { sql: 's.member' },
  member: { sql: 'payload ->> \'member\'' },
  which: { sql: 'payload ->> \'motion\'' },
  flaw: { sql: 'membership_motion.seats(jsonb_build_object(\'seat\', s.id, \'motion\', payload ->> \'motion\'))' },
}

// The founders of the founding motion, `m`, by `membership_motion.founders`.
const founders = (where: string) => ({ sql: `(SELECT count(*) FROM membership_motion.founders(m.id) o${where})`, notNull: true, type: 'number' } as const)

const scoping: Columns<Scoping> = {
  entries: { sql: 'x.n', notNull: true, type: 'number' },
  roots: { sql: 'x.roots', notNull: true, type: 'number' },
  chosen: { sql: 'x.form' },
  form: { sql: 'f.id' },
  started: { sql: 'x.started' },
  named: { sql: 'x.motion' },
  motion: { sql: 'm.id' },
  circle: { sql: 'm.circle', notNull: true },
  closed: { sql: 'm.closed' },
  decided: { sql: 'm.procedure' },
  root: { sql: 'r.id', notNull: true },
  procedure: { sql: 'r.procedure' },
  stray: {
    sql: '(SELECT p.id || \' takes \' || p.takes || \' but was adopted by \' || p.motion FROM policy.policy p WHERE p.takes IS NOT NULL AND p.motion <> m.id ORDER BY p.id LIMIT 1)',
  },
  founders: founders(''),
  unseated: founders(' WHERE NOT o.seated'),
  undecided: founders(' WHERE NOT o.decided'),
}

// Every guard membership-motion registers: those from rules, and those
// SQL's alone, each with why. `admits` and `closes`, both on an
// admission, each name their own rules.
export const guards = [
  { fn: 'membership_motion.ends', on: ['membership:member:suspend', 'membership:member:reinstate', 'membership:member:exclude'], columns: ending } satisfies Guard<Ending>,
  { fn: 'membership_motion.seats', on: ['circle:seat:add'], columns: seatAdding } satisfies Guard<SeatAdding>,
  { fn: 'membership_motion.unseats', on: ['circle:seat:remove'], columns: seatEnding } satisfies Guard<SeatEnding>,
  { fn: 'membership_motion.seats_role', on: ['circle:role:seat'], columns: roleSeating } satisfies Guard<RoleSeating>,
  { fn: 'membership_motion.unseats_role', on: ['circle:role:unseat'], columns: roleUnseating } satisfies Guard<RoleUnseating>,
  { fn: 'membership_motion.creates', on: ['circle:circle:create'], columns: circleCreating } satisfies Guard<CircleCreating>,
  { fn: 'membership_motion.amends', on: ['circle:circle:amend'], columns: circleAmending } satisfies Guard<CircleAmending>,
  { fn: 'membership_motion.arranges', on: ['circle:circle:arrange'], columns: layoutArranging } satisfies Guard<LayoutArranging>,
  { fn: 'membership_motion.shows', on: ['circle:circle:show'], columns: groupShowing } satisfies Guard<GroupShowing>,
  { fn: 'membership_motion.hides', on: ['circle:circle:hide-item'], columns: itemHiding } satisfies Guard<ItemHiding>,
  { fn: 'membership_motion.enables', on: ['circle:circle:enable'], columns: featureEnabling } satisfies Guard<FeatureEnabling>,
  { fn: 'membership_motion.installs', on: ['circle:circle:install'], columns: installing } satisfies Guard<Installing>,
  { fn: 'membership_motion.retires', on: ['circle:circle:retire'], columns: installing } satisfies Guard<Installing>,
  { fn: 'membership_motion.makes', on: ['circle:role:make'], columns: roleMaking } satisfies Guard<RoleMaking>,
  { fn: 'membership_motion.remakes', on: ['circle:role:amend'], columns: roleAmending } satisfies Guard<RoleAmending>,
  { fn: 'membership_motion.closes', on: ['membership:member:admit'], columns: closing, rules: closes } satisfies Guard<Closing>,
  { fn: 'membership_motion.admits', on: ['membership:member:admit'], columns: admitting, rules: admits } satisfies Guard<Admitting>,
  { fn: 'membership_motion.founds', on: ['membership-motion:scope:found'], columns: scoping } satisfies Guard<Scoping>,
  ...[
    'membership_motion.asks',
    'membership_motion.circle_asks',
    'membership_motion.role_asks',
    'membership_motion.amend_asks',
    'membership_motion.arrange_asks',
    'membership_motion.role_making_asks',
    'membership_motion.install_asks',
    'membership_motion.retire_asks',
    'membership_motion.support_asks',
  ].map((fn) => ({
    fn,
    sqlOnly: 'several records: each of the motion\'s actions of its kinds, judged against the members, circles, roles or the coop as they stand; a SELECT over them, no SELECT CASE',
  }) satisfies Guard),
  ...['membership_motion.supports', 'membership_motion.ends_support'].map((fn) => ({
    fn,
    sqlOnly: 'several records: the cited motion\'s actions of its kind, matched against the write\'s payload, and the members; an EXISTS over them, which no rule states',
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
