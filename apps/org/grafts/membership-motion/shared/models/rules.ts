import { rule, type Day, type Declared } from '@cella/org-models'

// Membership-motion's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the record, so a rule reads that, the payload and who wrote it
// when. That a cited motion asks what the write carries out reads its
// actions, several records, and whether its circle may still decide, and
// a seat counts, is authority: those rules are SQL's alone. A write
// citing a motion that has not carried is the motion feat's to refuse
// (`motion.carried`), so each rule of a write that cites one holds too
// where it has not.

// What a guard of a write that cites a motion reads first: whether that
// motion has not carried, by `membership_motion.uncarried`, and the motion.
interface Cites {
  uncarried: boolean
  motion: string | null
}

// What `ends` judges: the cited motion.
export type Ending = Cites

// What `seats` judges: the seat the payload names, as the write leaves
// it, and the cited motion.
export interface SeatAdding extends Cites {
  seat: number | null
  since: Day | null
  until: Day | null
  today: Day
}

// What `unseats` judges: the seat the payload names, as the write leaves
// it, and the cited motion.
export interface SeatEnding extends Cites {
  seat: number | null
  until: Day | null
  today: Day
}

// What `seats_role` judges: the role's seat the payload names, as the
// write leaves it, and the cited motion.
export interface RoleSeating extends Cites {
  seat: number | null
  role: string | null
  since: Day | null
  until: Day | null
  today: Day
}

// What `unseats_role` judges: the role's seat the payload names, as the
// write leaves it, and the cited motion.
export interface RoleUnseating extends Cites {
  seat: number | null
  role: string | null
  until: Day | null
  today: Day
}

// What `creates` judges: the circle the write made, and the cited motion.
export interface CircleCreating extends Cites {
  circle: string | null
  assembly: boolean | null
}

// What `amends` judges: the circle the write changed, and the cited
// motion.
export interface CircleAmending {
  circle: string | null
  motion: string | null
}

// What `arranges`, `shows`, `hides`, `enables`, `installs`, `retires` and `admits`
// judge: the cited motion.
export interface Carrying {
  motion: string | null
}

// What `makes` and `remakes` judge: the role the write made or changed,
// and the cited motion.
export interface RoleMaking extends Cites {
  role: string | null
}

// What `closes` judges: the seat the admission wrote, by its id and
// member, and the member the payload names.
export interface Closing {
  uncarried: boolean
  seat: number | null
  seated: string | null
  member: string | null
}

// What `founds` judges: the log, the form, the assembly and the founding
// motion the payload names.
export interface Scoping {
  // The entries the log holds, and the assemblies the founding makes.
  entries: number
  roots: number
  form: string | null
  // The founding motion the payload names, and the motion by it: its
  // circle and when it closed; and the assembly.
  named: string | null
  motion: string | null
  circle: string | null
  closed: Day | null
  root: string | null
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

const cited = { reason: 'no such motion is cited', fix: 'Cite the motion that carries the write.' }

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
    refuse: { reason: 'the cited motion does not admit the member with these shares', fix: 'Cite the motion that admits them.' },
  }),
]

export const closes: Declared[] = [
  rule<Closing>({
    on: admit,
    when: (s) => s.uncarried.eq(true).or(s.seat.exists().and(s.seated.eq(s.member))),
    refuse: { reason: 'an admission seats its member in the motion\'s circle', fix: 'Seat the member the admission admits.' },
  }),
  rule({
    on: admit,
    sqlOnly: 'several records: the seat against the cited motion\'s seats and the member\'s others, by seats',
    refuse: { reason: 'the admission\'s seat is not one the motion gives', fix: 'Seat the member as the motion gives.' },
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
    refuse: { reason: 'the cited motion does not ask this of the member', fix: 'Cite the motion that asks it.' },
  }),
  // seats
  rule<SeatAdding>({
    on: seatAdd,
    when: (s) => s.uncarried.eq(true).or(s.seat.exists()),
    refuse: { reason: 'no such seat', fix: 'Name the seat the write added.' },
  }),
  rule<SeatAdding>({
    on: seatAdd,
    when: (s) => s.uncarried.eq(true).or(s.since.eq(s.today).and(s.until.exists().not())),
    refuse: { reason: 'the seat was not added by this write', fix: 'Add the seat from the day.' },
  }),
  rule<SeatAdding>({
    on: seatAdd,
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: seatAdd,
    sqlOnly: 'several records: the cited motion\'s seats, one of them this',
    refuse: { reason: 'the cited motion does not give the seat', fix: 'Cite the motion that seats the member there.' },
  }),
  rule({
    on: seatAdd,
    sqlOnly: 'authority: whether the member\'s seat counts in the circle on the day, by circle_person.counts',
    refuse: { reason: 'the member may not sit in the circle', fix: 'Seat a member whose seat counts there.' },
  }),
  rule({
    on: seatAdd,
    sqlOnly: 'several records: the member\'s other seats in the circle',
    refuse: { reason: 'the member already sits in the circle so', fix: 'End that seat first.' },
  }),
  // unseats
  rule<SeatEnding>({
    on: seatRemove,
    when: (s) => s.uncarried.eq(true).or(s.seat.exists()),
    refuse: { reason: 'no such seat', fix: 'Name the seat the write ended.' },
  }),
  rule<SeatEnding>({
    on: seatRemove,
    when: (s) => s.uncarried.eq(true).or(s.until.eq(s.today)),
    refuse: { reason: 'the seat was not ended by this write', fix: 'End the seat on the day.' },
  }),
  rule<SeatEnding>({
    on: seatRemove,
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: seatRemove,
    sqlOnly: 'several records: the cited motion\'s seats it ends, one of them this',
    refuse: { reason: 'the cited motion does not end the seat', fix: 'Cite the motion that ends it.' },
  }),
  // seats_role
  rule<RoleSeating>({
    on: roleSeat,
    when: (s) => s.uncarried.eq(true).or(s.seat.exists().and(s.role.exists())),
    refuse: { reason: 'no such seat of a role', fix: 'Name the role\'s seat the write added.' },
  }),
  rule<RoleSeating>({
    on: roleSeat,
    when: (s) => s.uncarried.eq(true).or(s.since.eq(s.today).and(s.until.exists().not())),
    refuse: { reason: 'the seat was not added by this write', fix: 'Add the seat from the day.' },
  }),
  rule<RoleSeating>({
    on: roleSeat,
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: roleSeat,
    sqlOnly: 'several records: the cited motion\'s actions, one seating this role here',
    refuse: { reason: 'the cited motion does not seat the role in the circle', fix: 'Cite the motion that seats it.' },
  }),
  rule({
    on: roleSeat,
    sqlOnly: 'several records: the circle, the role and its other seats, by role_terms, its ELSE',
    refuse: { reason: 'the role\'s seat is not on the terms a role sits by', fix: 'Seat a role there is in another circle, once.' },
  }),
  // unseats_role
  rule<RoleUnseating>({
    on: roleUnseat,
    when: (s) => s.uncarried.eq(true).or(s.seat.exists().and(s.role.exists())),
    refuse: { reason: 'the role holds no such seat to end', fix: 'Name the role\'s seat the write ended.' },
  }),
  rule<RoleUnseating>({
    on: roleUnseat,
    when: (s) => s.uncarried.eq(true).or(s.until.eq(s.today)),
    refuse: { reason: 'the seat was not ended by this write', fix: 'End the seat on the day.' },
  }),
  rule<RoleUnseating>({
    on: roleUnseat,
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: roleUnseat,
    sqlOnly: 'several records: the cited motion\'s actions, one ending this role\'s seat here',
    refuse: { reason: 'the cited motion does not end the role\'s seat', fix: 'Cite the motion that ends it.' },
  }),
  // creates
  rule<CircleCreating>({
    on: create,
    when: (s) => s.uncarried.eq(true).or(s.circle.exists()),
    refuse: { reason: 'no such circle', fix: 'Name the circle the write made.' },
  }),
  rule<CircleCreating>({
    on: create,
    when: (s) => s.uncarried.eq(true).or(s.assembly.ne(true)),
    refuse: { reason: 'the assembly is made by the founding', fix: 'Create a working circle.' },
  }),
  rule<CircleCreating>({
    on: create,
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: create,
    sqlOnly: 'several records: the cited motion\'s actions, one creating this circle as it is',
    refuse: { reason: 'the cited motion does not create the circle so', fix: 'Cite the motion that creates it.' },
  }),
  rule({
    on: create,
    sqlOnly: 'several records: the default bundle in force on the day, by circle.bundle, against the payload\'s, compared as jsonb',
    refuse: { reason: 'the creation names no bundle but the one in force on its day', fix: 'Name the bundle in force.' },
  }),
  rule({
    on: create,
    sqlOnly: 'several records: the circle\'s copies of the bundle, by circle.copies, against the payload\'s and the bundle in force on the day',
    refuse: { reason: 'the creation carries no copies but the circle\'s own, one of each mandate of the bundle in force', fix: 'Issue the circle its copy of the bundle in force.' },
  }),
  // amends
  rule<CircleAmending>({
    on: amend,
    when: (s) => s.circle.exists(),
    refuse: { reason: 'a motion amends a circle there is', fix: 'Name a circle by its id.' },
  }),
  rule<CircleAmending>({
    on: amend,
    when: (s) => s.motion.exists(),
    refuse: cited,
  }),
  rule({
    on: amend,
    sqlOnly: 'several records: the cited motion\'s actions, one amending this circle to these terms',
    refuse: { reason: 'the cited motion does not amend the circle so', fix: 'Cite the motion that amends it.' },
  }),
  rule({
    on: amend,
    sqlOnly: 'several records: the circle as it was against the terms, by amend_terms, its ELSE',
    refuse: { reason: 'the amendment is not on the terms a circle is amended by', fix: 'Amend it as amend_terms allows.' },
  }),
  // arranges, shows, hides, enables
  rule<Carrying>({
    on: [arrange, show, hide, enable, install, retire],
    when: (s) => s.motion.exists(),
    refuse: cited,
  }),
  rule({
    on: [arrange, show, hide, enable],
    sqlOnly: 'several records: the cited motion\'s actions, one setting this so',
    refuse: { reason: 'the cited motion does not set this so', fix: 'Cite the motion that sets it.' },
  }),
  rule({
    on: [arrange, show, hide, enable],
    sqlOnly: 'authority: whether the motion\'s circle holds arrange-features over the circle still, by arrange_flaw, its ELSE',
    refuse: { reason: 'the motion\'s circle holds arrange-features over the circle no longer', fix: 'Put it to a circle holding it.' },
  }),
  // installs
  rule({
    on: install,
    sqlOnly: 'several records: the cited motion\'s actions, one installing these names',
    refuse: { reason: 'the cited motion does not install these feats', fix: 'Cite the motion that installs them.' },
  }),
  rule({
    on: install,
    sqlOnly: 'authority: whether the motion\'s circle holds install-feats over the root still, by install_root_flaw, its ELSE',
    refuse: { reason: 'the motion\'s circle holds install-feats by no mandate covering the root', fix: 'Put the install to a circle holding it over the root.' },
  }),
  // retires
  rule({
    on: retire,
    sqlOnly: 'several records: the cited motion\'s actions, one retiring these names',
    refuse: { reason: 'the cited motion does not retire these feats', fix: 'Cite the motion that retires them.' },
  }),
  rule({
    on: retire,
    sqlOnly: 'authority: whether the motion\'s circle holds install-feats over the root still, by install_root_flaw, its ELSE',
    refuse: { reason: 'the motion\'s circle holds install-feats by no mandate covering the root', fix: 'Put the retire to a circle holding it over the root.' },
  }),
  // makes, remakes
  rule<RoleMaking>({
    on: [make, remake],
    when: (s) => s.uncarried.eq(true).or(s.role.exists()),
    refuse: { reason: 'no such role', fix: 'Name the role the write made or changed.' },
  }),
  rule<RoleMaking>({
    on: [make, remake],
    when: (s) => s.uncarried.eq(true).or(s.motion.exists()),
    refuse: cited,
  }),
  rule({
    on: [make, remake],
    sqlOnly: 'several records: the cited motion\'s actions, one making or amending this role as it is',
    refuse: { reason: 'the cited motion does not make or amend the role so', fix: 'Cite the motion that does.' },
  }),
  rule({
    on: [make, remake],
    sqlOnly: 'several records: the role\'s terms against the circle\'s and the motion\'s, by make_terms or remake_terms',
    refuse: { reason: 'the role is not on the terms a role is made by', fix: 'Make it as make_terms allows.' },
  }),
  ...admits,
  ...closes,
  // founds
  rule<Scoping>({
    on: found,
    when: (s) => s.entries.le(0),
    refuse: { reason: 'a coop is founded once, as its log\'s first entry', fix: 'Found it on an empty log.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.form.exists(),
    refuse: { reason: 'the founding names no legal form cella offers', fix: 'Found it as a form cella offers.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the policies, each taking a default of the form',
    refuse: { reason: 'a policy takes the default of another form', fix: 'Take the defaults of the form founded.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the policies, one taking a default of the form',
    refuse: { reason: 'no policy takes one of the form\'s defaults', fix: 'Take its defaults.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.roots.eq(1),
    refuse: { reason: 'a coop is founded with one assembly', fix: 'Make one assembly.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the procedures the policies in force at the root make',
    refuse: { reason: 'the root decides by a procedure no policy in force there makes', fix: 'Found it with the procedure its root decides by.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.named.exists(),
    refuse: { reason: 'the founding names no founding motion', fix: 'Name the motion that adopted the form\'s defaults.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.motion.exists(),
    refuse: { reason: 'the founding motion is no motion', fix: 'Name the motion that adopted the form\'s defaults.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.circle.eq(s.root),
    refuse: { reason: 'a coop is founded by a motion of its root', fix: 'Name a motion of the assembly.' },
  }),
  rule<Scoping>({
    on: found,
    when: (s) => s.closed.exists(),
    refuse: { reason: 'a coop is founded by a motion its founders closed', fix: 'Close the founding motion first.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the founding motion\'s stances, counted by its procedure, by motion.passes',
    refuse: { reason: 'a coop is founded by a motion its founders carried', fix: 'Carry the founding motion.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the policies taking a default, each adopted by the founding motion',
    refuse: { reason: 'the founding motion adopts every policy taking a default of the form', fix: 'Adopt them all by it.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the founders, members by the day the motion closed',
    refuse: { reason: 'the founding motion closed with no founder', fix: 'Found it with members by the day it closes.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: each founder\'s seat with a vote in the root that day',
    refuse: { reason: 'a founder had no seat with a vote in the root', fix: 'Seat every founder in the root, in a role that votes.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: each founder\'s stance on the founding motion',
    refuse: { reason: 'a founder gave no stance on the founding motion', fix: 'Have each founder decide it before it closes.' },
  }),
  rule({
    on: found,
    sqlOnly: 'several records: the founders, the signer among them',
    refuse: { reason: 'the founding\'s signer is none of its founders', fix: 'Sign it as a founder.' },
  }),
  rule({
    on: found,
    sqlOnly: 'authority: whether the signer sits in the root on the day, by circle_person.sits_in',
    refuse: { reason: 'the founding\'s signer does not sit in the root', fix: 'Sign it as a founder seated there.' },
  }),
  rule({
    on: found,
    sqlOnly: 'authority: whether the signer holds a seat that votes in the root by its procedure',
    refuse: { reason: 'the founding\'s signer has no vote in the root', fix: 'Sign it as a founder seated in a role that votes.' },
  }),
]
