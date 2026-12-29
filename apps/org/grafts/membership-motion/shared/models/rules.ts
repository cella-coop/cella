import { rule, type Day, type Declared } from '@cella/org-models'

// Membership-motion's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its words to the `THEN` it says,
// and its conformance test holds the two equal, and refusing and
// allowing alike, in the same words. A guard judges a write as it
// leaves the record, so a rule reads that, the payload and who wrote it
// when. That a cited motion asks what the write carries out reads its
// actions, several records, and whether its circle may still decide, and
// a seat counts, is authority: those rules are SQL's alone. A write
// citing a motion that has not carried is the motion feat's to refuse
// (`motion.carried`), so each rule of a write that cites one holds too
// where it has not. A rule's words name what it read, never a person.

// What a guard of a write that cites a motion reads first: whether that
// motion has not carried, by `membership_motion.uncarried`, the motion,
// and its id as the payload names it, `which`, there or not.
interface Cites {
  uncarried: boolean
  motion: string | null
  which: string | null
}

// What `ends` judges: the cited motion, and the verb of the write, as
// `suspend`.
export interface Ending extends Cites {
  verb: string
}

// What `seats` judges: the seat the payload names, by its number as the
// payload names it, as the write leaves it, its circle and its place
// there, `ops as treasurer`, the cited motion, and why the member's seat
// in the circle does not count on the day, null where it counts.
export interface SeatAdding extends Cites {
  numbered: number | null
  seat: number | null
  since: Day | null
  until: Day | null
  today: Day
  circle: string | null
  place: string | null
  unseated: string | null
}

// What `unseats` judges: the seat the payload names, as the write leaves
// it, the circle the payload names, `within`, and the seat's, and the
// cited motion.
export interface SeatEnding extends Cites {
  numbered: number | null
  seat: number | null
  until: Day | null
  today: Day
  within: string | null
  circle: string | null
}

// What `seats_role` judges: the role's seat the payload names, as the
// write leaves it, its circle, the cited motion, and what
// `membership_motion.role_terms` finds of it, null where none.
export interface RoleSeating extends Cites {
  numbered: number | null
  seat: number | null
  role: string | null
  since: Day | null
  until: Day | null
  today: Day
  circle: string | null
  flaw: string | null
}

// What `unseats_role` judges: the role's seat the payload names, as the
// write leaves it, the role and circle the payload names, `named` and
// `within`, and the seat's, and the cited motion.
export interface RoleUnseating extends Cites {
  seat: number | null
  role: string | null
  until: Day | null
  today: Day
  named: string | null
  within: string | null
  circle: string | null
}

// What `creates` judges: the circle the write made, by its id as the
// payload names it, its name, the cited motion, and the day.
export interface CircleCreating extends Cites {
  named: string | null
  circle: string | null
  name: string | null
  assembly: boolean | null
  today: Day
}

// What `amends` judges: the circle the write changed, by its id as the
// payload names it, the terms the write gives it, the cited motion, and
// what `membership_motion.amend_terms` finds of them, null where none.
export interface CircleAmending {
  named: string | null
  circle: string | null
  motion: string | null
  which: string | null
  terms: string | null
  flaw: string | null
}

// What `admits` judges: the cited motion.
export interface Carrying {
  motion: string | null
  which: string | null
}

// What `admits` judges of the shares the admission subscribes.
export interface Admitting extends Carrying {
  shares: number | null
}

// What `arranges`, `shows`, `hides` and `enables` judge: the cited
// motion, the circle the payload names, `subject`, what it sets there,
// and what `membership_motion.arrange_flaw` finds, null where none.
export interface Arranging extends Carrying {
  subject: string | null
  flaw: string | null
}

export interface LayoutArranging extends Arranging {
  features: string | null
}

export interface GroupShowing extends Arranging {
  group: string | null
}

export interface ItemHiding extends Arranging {
  item: string | null
}

export interface FeatureEnabling extends Arranging {
  feature: string | null
}

// What `installs` and `retires` judge: the cited motion, the names the
// payload gives, and what `membership_motion.install_root_flaw` finds,
// null where none.
export interface Installing extends Carrying {
  names: string | null
  flaw: string | null
}

// What `makes` and `remakes` judge first: the role the write made or
// changed, by its id as the payload names it, and the cited motion.
interface RoleNaming extends Cites {
  named: string | null
  role: string | null
}

// What `makes` judges: the role's circle and name, and what
// `membership_motion.make_terms` finds, null where none.
export interface RoleMaking extends RoleNaming {
  circle: string | null
  name: string | null
  flaw: string | null
}

// What `remakes` judges: the terms the write gives the role, and what
// `membership_motion.remake_terms` finds, null where none.
export interface RoleAmending extends RoleNaming {
  terms: string | null
  flaw: string | null
}

// What `closes` judges: the seat the admission wrote, by its id and
// member, the member the payload names, the motion it names, and what
// `membership_motion.seats` finds of the seat, null where none.
export interface Closing {
  uncarried: boolean
  seat: number | null
  seated: string | null
  member: string | null
  which: string | null
  flaw: string | null
}

// What `founds` judges: the log, the form, the assembly and the founding
// motion the payload names.
export interface Scoping {
  // The entries the log holds, and the assemblies the founding makes.
  entries: number
  roots: number
  // The form the payload names, the form by it, and the form its
  // template's parameters name, or none where it started from none.
  chosen: string | null
  form: string | null
  started: string | null
  // The founding motion the payload names, and the motion by it: its
  // circle, when it closed and its procedure; and the assembly, and the
  // procedure it decides by.
  named: string | null
  motion: string | null
  circle: string | null
  closed: Day | null
  decided: string | null
  root: string | null
  procedure: string | null
  // A policy taking a default the founding motion did not adopt, as
  // `po-3 takes d-1 but was adopted by m-2`, or null; the founders, and
  // those with no seat that votes and with no stance.
  stray: string | null
  founders: number
  unseated: number
  undecided: number
}

const suspend = 'membership:member:suspend'
const reinstate = 'membership:member:reinstate'
const exclude = 'membership:member:exclude'
const seatAdd = 'circle:seat:add'
const seatRemove = 'circle:seat:remove'
const roleSeat = 'circle:role:seat'
const roleUnseat = 'circle:role:unseat'
const create = 'circle:circle:create'
const amend = 'circle:circle:amend'
const arrange = 'circle:circle:arrange'
const show = 'circle:circle:show'
const hide = 'circle:circle:hide-item'
const enable = 'circle:circle:enable'
const install = 'circle:circle:install'
const retire = 'circle:circle:retire'
const make = 'circle:role:make'
const remake = 'circle:role:amend'
const admit = 'membership:member:admit'
const found = 'membership-motion:scope:found'

const cited = { reason: 'no motion {which}', fix: 'Cite the motion that carries the write.' }

// `admits`' and `closes`' rules, two guards on an admission, each naming
// its own.
export const admits: Declared[] = [
  rule<Carrying>({
    on: admit,
    when: (s) => s.motion.exists(),
    refuse: cited,
  }),
  rule({
    on: admit,
    sqlOnly: 'several records: the cited motion\'s actions, one admitting this member with these shares',
    refuse: { reason: 'motion {motion} does not admit the member with {shares} shares', fix: 'Cite the motion that admits them.' },
  }),
]

export const closes: Declared[] = [
  rule<Closing>({
    on: admit,
    when: (s) => s.uncarried.eq(true).or(s.seat.exists().and(s.seated.eq(s.member))),
    refuse: {
      reason: 'motion {which} admits a member this write seats nowhere: an admission makes its member a member of the root circle',
      fix: 'Seat the member the admission admits.',
    },
  }),
  rule({
    on: admit,
    sqlOnly: 'several records: the seat against the cited motion\'s seats and the member\'s others, by seats',
    refuse: { reason: 'the admission\'s seat is not one the motion gives: {flaw}', fix: 'Seat the member as the motion gives.' },
  }),
]

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  // ends
  rule<Ending>({
    on: [suspend, reinstate, exclude],
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: [suspend, reinstate, exclude],
    sqlOnly: 'several records: the cited motion\'s actions, one of this kind for this member',
    refuse: { reason: 'motion {motion} does not {verb} the member', fix: 'Cite the motion that asks it.' },
  }),
  // seats
  rule<SeatAdding>({
    on: seatAdd,
    when: (s) => s.uncarried.eq(true).or(s.seat.exists()),
    refuse: { reason: 'no seat {numbered}', fix: 'Name the seat the write added.' },
  }),
  rule<SeatAdding>({
    on: seatAdd,
    when: (s) => s.uncarried.eq(true).or(s.since.eq(s.today).and(s.until.exists().not())),
    refuse: { reason: 'seat {seat} was not added by this write', fix: 'Add the seat from {today}.' },
  }),
  rule<SeatAdding>({
    on: seatAdd,
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: seatAdd,
    sqlOnly: 'several records: the cited motion\'s seats, one of them this',
    refuse: { reason: 'motion {motion} does not seat the member in {place}', fix: 'Cite the motion that seats the member there.' },
  }),
  rule({
    on: seatAdd,
    sqlOnly: 'authority: whether the member\'s seat counts in the circle on the day, by circle_person.counts',
    refuse: { reason: 'the member may not sit in {circle}: {unseated}', fix: 'Seat a member whose seat counts there.' },
  }),
  rule({
    on: seatAdd,
    sqlOnly: 'several records: the member\'s other seats in the circle',
    refuse: { reason: 'the member already sits in {place}', fix: 'End that seat first.' },
  }),
  // unseats
  rule<SeatEnding>({
    on: seatRemove,
    when: (s) => s.uncarried.eq(true).or(s.seat.exists()),
    refuse: { reason: 'no seat {numbered} of the member\'s is held in {within}', fix: 'Name the seat the write ended.' },
  }),
  rule<SeatEnding>({
    on: seatRemove,
    when: (s) => s.uncarried.eq(true).or(s.until.eq(s.today)),
    refuse: { reason: 'seat {seat} was not ended by this write', fix: 'End the seat on {today}.' },
  }),
  rule<SeatEnding>({
    on: seatRemove,
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: seatRemove,
    sqlOnly: 'several records: the cited motion\'s seats it ends, one of them this',
    refuse: { reason: 'motion {motion} does not end the member\'s seat in {circle}', fix: 'Cite the motion that ends it.' },
  }),
  // seats_role
  rule<RoleSeating>({
    on: roleSeat,
    when: (s) => s.uncarried.eq(true).or(s.seat.exists().and(s.role.exists())),
    refuse: { reason: 'no seat of a role {numbered}', fix: 'Name the role\'s seat the write added.' },
  }),
  rule<RoleSeating>({
    on: roleSeat,
    when: (s) => s.uncarried.eq(true).or(s.since.eq(s.today).and(s.until.exists().not())),
    refuse: { reason: 'seat {seat} was not added by this write', fix: 'Add the seat from {today}.' },
  }),
  rule<RoleSeating>({
    on: roleSeat,
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: roleSeat,
    sqlOnly: 'several records: the cited motion\'s actions, one seating this role here',
    refuse: { reason: 'motion {motion} does not seat the {role} role in {circle}', fix: 'Cite the motion that seats it.' },
  }),
  rule({
    on: roleSeat,
    sqlOnly: 'several records: the circle, the role and its other seats, by role_terms',
    refuse: { reason: 'the {role} role\'s seat is not on the terms a role sits by: {flaw}', fix: 'Seat a role there is in another circle, once.' },
  }),
  // unseats_role
  rule<RoleUnseating>({
    on: roleUnseat,
    when: (s) => s.uncarried.eq(true).or(s.seat.exists().and(s.role.exists())),
    refuse: { reason: 'the {named} role holds no seat in {within} to end', fix: 'Name the role\'s seat the write ended.' },
  }),
  rule<RoleUnseating>({
    on: roleUnseat,
    when: (s) => s.uncarried.eq(true).or(s.until.eq(s.today)),
    refuse: { reason: 'seat {seat} was not ended by this write', fix: 'End the seat on {today}.' },
  }),
  rule<RoleUnseating>({
    on: roleUnseat,
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: roleUnseat,
    sqlOnly: 'several records: the cited motion\'s actions, one ending this role\'s seat here',
    refuse: { reason: 'motion {motion} does not end the {role} role\'s seat in {circle}', fix: 'Cite the motion that ends it.' },
  }),
  // creates
  rule<CircleCreating>({
    on: create,
    when: (s) => s.uncarried.eq(true).or(s.circle.exists()),
    refuse: { reason: 'no circle {named}', fix: 'Name the circle the write made.' },
  }),
  rule<CircleCreating>({
    on: create,
    when: (s) => s.uncarried.eq(true).or(s.assembly.ne(true)),
    refuse: { reason: '{circle} is the assembly, which the founding makes', fix: 'Create a working circle.' },
  }),
  rule<CircleCreating>({
    on: create,
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: create,
    sqlOnly: 'several records: the cited motion\'s actions, one creating this circle as it is',
    refuse: { reason: 'motion {motion} does not create {circle} as {name}', fix: 'Cite the motion that creates it.' },
  }),
  rule({
    on: create,
    sqlOnly: 'several records: the default bundle in force on the day, by circle.bundle, against the payload\'s, compared as jsonb',
    refuse: { reason: 'the creation of {circle} names no bundle but the one in force on {today}', fix: 'Name the bundle in force.' },
  }),
  rule({
    on: create,
    sqlOnly: 'several records: the circle\'s copies of the bundle, by circle.copies, against the payload\'s and the bundle in force on the day',
    refuse: {
      reason: 'the creation of {circle} carries no copies but its own, one of each mandate of the bundle in force on {today}',
      fix: 'Issue the circle its copy of the bundle in force.',
    },
  }),
  // amends
  rule<CircleAmending>({
    on: amend,
    when: (s) => s.circle.exists(),
    refuse: { reason: 'no circle {named}: a motion amends a circle there is', fix: 'Name a circle by its id.' },
  }),
  rule<CircleAmending>({
    on: amend,
    when: (s) => s.motion.exists(),
    refuse: cited,
  }),
  rule({
    on: amend,
    sqlOnly: 'several records: the cited motion\'s actions, one amending this circle to these terms',
    refuse: { reason: 'motion {motion} does not amend {circle} to {terms}', fix: 'Cite the motion that amends it.' },
  }),
  rule({
    on: amend,
    sqlOnly: 'several records: the circle as it was against the terms, by amend_terms',
    refuse: { reason: 'the amendment of {circle} is not on the terms a circle is amended by: {flaw}', fix: 'Amend it as amend_terms allows.' },
  }),
  // arranges, shows, hides, enables, installs, retires
  rule<Carrying>({
    on: [arrange, show, hide, enable, install, retire],
    when: (s) => s.motion.exists(),
    refuse: cited,
  }),
  rule({
    on: arrange,
    sqlOnly: 'several records: the cited motion\'s actions, one arranging these features',
    refuse: { reason: 'motion {motion} does not arrange {subject}\'s features as {features}', fix: 'Cite the motion that arranges them.' },
  }),
  rule({
    on: show,
    sqlOnly: 'several records: the cited motion\'s actions, one showing this group so',
    refuse: { reason: 'motion {motion} does not set whether {subject} shows {group} so', fix: 'Cite the motion that sets it.' },
  }),
  rule({
    on: hide,
    sqlOnly: 'several records: the cited motion\'s actions, one hiding this menu item so',
    refuse: { reason: 'motion {motion} does not set whether {subject} hides {item} so', fix: 'Cite the motion that sets it.' },
  }),
  rule({
    on: enable,
    sqlOnly: 'several records: the cited motion\'s actions, one enabling this feature so',
    refuse: { reason: 'motion {motion} does not set whether {subject} enables {feature} so', fix: 'Cite the motion that sets it.' },
  }),
  rule({
    on: [arrange, show, hide, enable],
    sqlOnly: 'authority: whether the motion\'s circle holds arrange-features over the circle still, by arrange_flaw',
    refuse: { reason: 'motion {motion} may not arrange {subject} any longer: {flaw}', fix: 'Put it to a circle holding it.' },
  }),
  // installs
  rule({
    on: install,
    sqlOnly: 'several records: the cited motion\'s actions, one installing these names',
    refuse: { reason: 'motion {motion} does not install {names}', fix: 'Cite the motion that installs them.' },
  }),
  rule({
    on: install,
    sqlOnly: 'authority: whether the motion\'s circle holds install-feats over the root still, by install_root_flaw',
    refuse: { reason: 'motion {motion} may not install {names}: {flaw}', fix: 'Put the install to a circle holding it over the root.' },
  }),
  // retires
  rule({
    on: retire,
    sqlOnly: 'several records: the cited motion\'s actions, one retiring these names',
    refuse: { reason: 'motion {motion} does not retire {names}', fix: 'Cite the motion that retires them.' },
  }),
  rule({
    on: retire,
    sqlOnly: 'authority: whether the motion\'s circle holds install-feats over the root still, by install_root_flaw',
    refuse: { reason: 'motion {motion} may not retire {names}: {flaw}', fix: 'Put the retire to a circle holding it over the root.' },
  }),
  // makes, remakes
  rule<RoleNaming>({
    on: [make, remake],
    when: (s) => s.uncarried.eq(true).or(s.role.exists()),
    refuse: { reason: 'no role {named}', fix: 'Name the role the write made or changed.' },
  }),
  rule<RoleNaming>({
    on: [make, remake],
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: make,
    sqlOnly: 'several records: the cited motion\'s actions, one making this role as it is',
    refuse: { reason: 'motion {motion} does not make the {role} role in {circle} as {name}', fix: 'Cite the motion that makes it.' },
  }),
  rule({
    on: make,
    sqlOnly: 'several records: the role\'s terms against the circle\'s and the motion\'s, by make_terms',
    refuse: { reason: 'the {role} role is not on the terms a role is made by: {flaw}', fix: 'Make it as make_terms allows.' },
  }),
  rule({
    on: remake,
    sqlOnly: 'several records: the cited motion\'s actions, one amending this role to these terms',
    refuse: { reason: 'motion {motion} does not amend the {role} role to {terms}', fix: 'Cite the motion that amends it.' },
  }),
  rule({
    on: remake,
    sqlOnly: 'several records: the role\'s terms against the circle\'s and what it was, by remake_terms',
    refuse: { reason: 'the amendment of the {role} role is not on the terms a role is amended by: {flaw}', fix: 'Amend it as remake_terms allows.' },
  }),
  ...admits,
  ...closes,
  // founds
  rule<Scoping>({
    on: found,
    when: (s) => s.entries.le(0),
    refuse: { reason: 'a coop is founded once, as its log\'s first entry; the log holds {entries} already', fix: 'Found it on an empty log.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.form.exists(),
    refuse: { reason: 'the founding names {chosen}, no legal form cella offers', fix: 'Found it as a form cella offers.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.started.exists().not().or(s.started.eq(s.form)),
    refuse: { reason: 'the founding is of {form}, but the template it started from is of {started}', fix: 'Found it from a template of the form founded.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the policies, each taking a default of the form',
    refuse: { reason: 'a policy takes the default of another form than {form}', fix: 'Take the defaults of the form founded.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the policies, one taking a default of the form',
    refuse: { reason: 'no policy takes one of the defaults of {form}', fix: 'Take its defaults.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.roots.eq(1),
    refuse: { reason: 'a coop is founded with one assembly; this founding makes {roots}', fix: 'Make one assembly.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the procedures the policies in force at the root make',
    refuse: { reason: 'the root, {root}, decides by {procedure}, which no policy in force there makes', fix: 'Found it with the procedure its root decides by.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.named.exists(),
    refuse: { reason: 'the founding names no founding motion', fix: 'Name the motion of {root} that adopted the form\'s defaults.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.motion.exists(),
    refuse: { reason: 'the founding names {named}, which is no motion', fix: 'Name the motion of {root} that adopted the form\'s defaults.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.circle.eq(s.root),
    refuse: { reason: 'motion {motion} is a motion of {circle}, not of {root}: a coop is founded by a motion of its root', fix: 'Name a motion of the assembly.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.closed.exists(),
    refuse: { reason: 'motion {motion} is not closed: a coop is founded by a motion its founders closed', fix: 'Close the founding motion first.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the founding motion\'s stances, counted by its procedure, by motion.passes',
    refuse: { reason: 'motion {motion} is not carried by {decided} as its roll counts it: a coop is founded by a motion its founders carried', fix: 'Carry the founding motion.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the policies taking a default, each adopted by the founding motion',
    refuse: { reason: '{stray}, not {motion}: the founding motion adopts every policy taking a default of the form', fix: 'Adopt them all by it.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the founders, members by the day the motion closed',
    refuse: { reason: 'motion {motion} closed on {closed} with no founder, a member whose membership began by then', fix: 'Found it with members by the day it closes.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: each founder\'s seat with a vote in the root that day',
    refuse: { reason: '{unseated} of the {founders} founders had no seat with a vote in {root} on {closed}', fix: 'Seat every founder in the root, in a role that votes by {decided}.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: each founder\'s stance on the founding motion',
    refuse: { reason: '{undecided} of the {founders} founders gave no stance on motion {motion}', fix: 'Have each founder decide it before it closes.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the founders, the signer among them',
    refuse: { reason: 'the founding\'s signer is none of its founders, the members by {closed}', fix: 'Sign it as a founder.' },
  }),
  rule({
    on: found,
    sqlOnly: 'authority: whether the signer sits in the root on the day, by circle_person.sits_in',
    refuse: { reason: 'the founding\'s signer does not sit in {root}', fix: 'Sign it as a founder seated there.' },
  }),
  rule({
    on: found,
    sqlOnly: 'authority: whether the signer holds a seat that votes in the root by its procedure',
    refuse: { reason: 'the founding\'s signer has no vote in {root}', fix: 'Sign it as a founder seated in a role that votes by {procedure}.' },
  }),
]
