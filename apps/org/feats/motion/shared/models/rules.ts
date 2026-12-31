import { rule, type Day, type Declared } from '@cella/org-models'

// Motion's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the motion, so a rule reads that, the payload and who wrote it
// when. Several guards judge one command here, each by its own rules, so
// they are declared guard by guard, each list named for the guard that
// names it as its own rules, in the order it tries them: the first that
// refuses says why. What a motion's roll, its actions, its circle's
// mandates and the policies in force hold reads several records, and
// whether the actor sits in a circle is authority: those rules are SQL's
// alone.

const propose = 'motion:motion:propose'
const close = 'motion:motion:close'
const vote = 'motion:motion:vote'
const post = 'motion:message:post'
const adopt = 'motion:policy:adopt'
const end = 'motion:policy:end'

// The writes that cite a motion which this feat registers in
// `motion.cites` itself: its adoption and its ending of a policy. A
// graft's cited write, listed there too, takes the same guards.
export const cites = [adopt, end]

// Every guard that finds the motion the payload names says it by its id
// as the payload names it, `which`, there or not.

// What `motion.closes` judges: the motion the payload names, as the
// close leaves it, every field of it null where there is none.
export interface Closing {
  which: string | null
  id: string | null
  closed: Day | null
  deadline: Day | null
  today: Day
}

// What `motion.authored` judges: the motion the payload names, the
// author the payload names it proposed as, and what kind of grantee its
// author is, a circle or a role, on the verdict date.
export interface Authoring {
  which: string | null
  id: string | null
  author: string | null
  named: string | null
  circle: string | null
  kind: 'circle' | 'role' | null
  today: Day
}

// What `motion.proposes` judges: the motion the payload names, as the
// proposal leaves it, its actions, and how many the payload names.
export interface Proposing {
  which: string | null
  id: string | null
  proposed: Day | null
  closed: Day | null
  deadline: Day | null
  actions: { n: number }[]
  named: number
  today: Day
}

// What `motion.balloted` judges: the motion's ballot, and the one the
// payload names.
export interface Balloting {
  id: string | null
  ballot: string | null
  named: string | null
}

// What `motion.decides_by` judges: the days of the policy that made the
// motion's procedure, both null for a procedure built in, and the
// procedure.
export interface Deciding {
  procedure: string | null
  applies: Day | null
  ends: Day | null
  today: Day
}

// What `motion.sits` and `motion.carried` judge first: the motion the
// payload names, whether it closed, its circle and its method.
export interface Citing {
  which: string | null
  id: string | null
  closed: Day | null
  circle: string | null
  method: string | null
}

// What `motion.carried` judges: what `motion.sits` judges, the op the
// write makes, and the entry that carried the last of the motion's
// actions that op carries out, where the close has carried them all.
export interface Carrying extends Citing {
  op: string
  carrier: number | null
}

// What `motion.mandated` judges: the motion the payload names, its
// circle, the power the cited write needs, and the circle the write
// concerns (`motion.concerns`), which the mandate's scope must cover.
export interface Mandating {
  which: string | null
  id: string | null
  circle: string | null
  power: string
  op: string
  about: string | null
}

// What `motion.own_stance` judges: the member the stance is given as,
// and who gives it.
export interface Standing {
  member: string | null
  actor: string | null
}

// What `motion.on_roll` judges: the member's place on the motion's
// roll, null where they hold none, the motion the payload names, its
// circle, and why the member's seat there does not count that day, null
// where it counts.
export interface Rolled {
  roll: string | null
  motion: string | null
  circle: string | null
  unseated: string | null
}

// What `motion.seals` judges: whether the motion is taken by secret
// ballot, and whether the stance is logged by its commitment.
export interface Sealing {
  motion: string | null
  secret: boolean
  committed: boolean
}

// What `motion.posts` judges: the message the payload names, as the post
// leaves it, the motion and the message it answers as the payload names
// them, and who posts it.
export interface Posting {
  // The message's receipt as the payload names it, there or not.
  numbered: string | null
  message: number | null
  member: string | null
  motion: string | null
  reply: number | null
  named: string | null
  replying: number | null
  actor: string | null
}

// What `motion.adopts` judges: the cited motion, its action the payload
// numbers, and the policy the register holds for it, as the adoption
// leaves them, every field null where there is none.
export interface Adopting {
  which: string | null
  // The action's number as the payload names it.
  numbered: number | null
  id: string | null
  // The motion's circle.
  circle: string | null
  // The action's number and kind, the kind of policy it asks, the hash
  // of its wordings, and the days it names: `starts`, the day it names
  // or the verdict date, whichever is later, and `until`.
  step: number | null
  action: string | null
  asked: string | null
  worded: string | null
  starts: Day | null
  until: Day | null
  protects: string | null
  defaults: string | null
  replacing: string | null
  // The policy the register holds for the action, and what it holds of it.
  policy: string | null
  of: string | null
  kind: string | null
  motion: string | null
  number: number | null
  hash: string | null
  // Its hash in hex, as the entry commits to it.
  hex: string | null
  adopted: Day | null
  applies: Day | null
  ends: Day | null
  replaces: string | null
  protected: string | null
  takes: string | null
  // The policy and the hash the payload names.
  named: string | null
  committed: string | null
  today: Day
  // What `motion.replacement_flaw`, `policy.takes_flaw` and
  // `motion.protection_flaw` find, each null where none.
  replacement: string | null
  defaulted: string | null
  protection: string | null
}

// What `motion.ends` judges: the cited motion, its action the payload
// numbers, and the policy that action names, as the end leaves it.
export interface Ending {
  which: string | null
  // The action's number as the payload names it.
  numbered: number | null
  id: string | null
  circle: string | null
  action: string | null
  // `<motion>/<n>`, the action's id.
  cite: string | null
  policy: string | null
  of: string | null
  ends: Day | null
  endedBy: string | null
  // The policy and the day the payload names.
  named: string | null
  dated: string | null
  today: Day
  // The verdict date as the payload writes it.
  stamp: string
  // What `motion.protection_flaw` finds, or null.
  protection: string | null
}

const noMotion = { reason: 'no motion {which}', fix: 'Name a motion the org holds.' }

// The motion is there; a handler refuses one it cannot load in the same
// words, before its payload is built.
export const known = rule<Closing>({ on: close, when: (s) => s.id.exists(), refuse: noMotion })

// It closes on its deadline or after; a close refused before evolve says
// the same.
export const openUntil = rule<Closing>({
  on: close,
  when: (s) => s.closed.ge(s.deadline),
  refuse: { reason: 'motion {id} is open until {deadline}', fix: 'Close it on {deadline} or after.' },
})

// Each guard's rules, in the order it tries them, which it names as its
// own: several guards judge one command here.
export const closes: Declared[] = [
  known,
  rule<Closing>({
    on: close,
    when: (s) => s.closed.eq(s.today),
    refuse: { reason: 'the write did not close motion {id} on its day', fix: 'Close an open motion.' },
  }),
  openUntil,
]

export const authored: Declared[] = [
  rule<Authoring>({ on: propose, when: (s) => s.id.exists(), refuse: noMotion }),
  rule<Authoring>({
    on: propose,
    when: (s) => s.author.eq(s.named),
    refuse: { reason: 'motion {id} is proposed as {author}, not as {named} as its payload names', fix: 'Name the author it is proposed as.' },
  }),
  rule<Authoring>({
    on: propose,
    when: (s) => s.author.eq(s.circle).or(s.kind.ne('circle')),
    refuse: { reason: 'a motion of {circle} is proposed as {circle} or as a role, not as {author}, another circle', fix: 'Propose it as its circle, or as a role you hold.' },
  }),
  rule({
    on: propose,
    sqlOnly: 'several records: the proposer\'s tenures of the role it is proposed as, on the verdict date, in circle.tenure',
    refuse: { reason: 'the {author} role is held by no tenure of the proposer\'s on {today}', fix: 'Propose it as {circle}, or as a role you hold that day.' },
  }),
]

export const proposes: Declared[] = [
  rule<Proposing>({ on: propose, when: (s) => s.id.exists(), refuse: noMotion }),
  rule<Proposing>({
    on: propose,
    when: (s) => s.proposed.eq(s.today).and(s.closed.exists().not()),
    refuse: { reason: 'the write did not propose motion {id}', fix: 'Propose a new motion.' },
  }),
  rule<Proposing>({
    on: propose,
    when: (s) => s.deadline.gt(s.proposed),
    refuse: { reason: 'motion {id}\'s deadline, {deadline}, does not come after {proposed}, the day it is proposed', fix: 'Set a deadline after {proposed}.' },
  }),
  rule<Proposing>({
    on: propose,
    when: (s) => s.actions.count().eq(s.named),
    refuse: { reason: 'motion {id} decides otherwise than its payload names', fix: 'Propose it with the actions it decides.' },
  }),
]

export const balloted: Declared[] = [
  rule<Balloting>({
    on: propose,
    when: (s) => s.id.exists().not().or(s.ballot.eq(s.named)),
    refuse: { reason: 'motion {id} is taken by {ballot} ballot, not {named} as its payload names', fix: 'Name the ballot it is taken by.' },
  }),
]

export const decidesBy: Declared[] = [
  rule<Deciding>({
    on: propose,
    when: (s) => s.applies.le(s.today).and(s.ends.gt(s.today)),
    refuse: { reason: 'procedure {procedure} is in no policy in force on {today}', fix: 'Put it to a procedure in force today.' },
  }),
]

export const sits: Declared[] = [
  rule<Citing>({ on: [propose, close, post], when: (s) => s.id.exists(), refuse: noMotion }),
  rule({
    on: [propose, close, post],
    sqlOnly: 'authority: the actor\'s seat that counts in the motion\'s circle, or for a post in the circle its procedure consults, as circle_person reads it; or for a close, the scope itself on a motion past its deadline (cella.by_scope())',
    refuse: { reason: 'the actor holds no seat in {circle}, the circle of motion {id}', fix: 'Take a seat in {circle} first.' },
  }),
]

export const ownStance: Declared[] = [
  rule<Standing>({
    on: vote,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'no one votes for another', fix: 'Give your own stance.' },
  }),
]

export const onRoll: Declared[] = [
  rule<Rolled>({
    on: vote,
    when: (s) => s.roll.exists(),
    refuse: { reason: 'the member is not on the roll of motion {motion}', fix: 'Vote on a motion whose roll you are on.' },
  }),
  rule({
    on: vote,
    sqlOnly: 'authority: whether the member\'s seat counts in the motion\'s circle on the verdict date, as circle_person.counts reads it',
    refuse: { reason: 'the member may sit in {circle} no longer: {unseated}', fix: 'Vote from a seat that counts.' },
  }),
]

export const seals: Declared[] = [
  rule<Sealing>({
    on: vote,
    when: (s) => s.secret.eq(false).or(s.committed.eq(true)),
    refuse: { reason: 'motion {motion} is a secret ballot: a stance on it is logged by its commitment alone', fix: 'Commit to the stance.' },
  }),
  rule<Sealing>({
    on: vote,
    when: (s) => s.secret.eq(true).or(s.committed.eq(false)),
    refuse: { reason: 'motion {motion} is an open ballot: a stance on it is logged as given', fix: 'Give the stance as it is.' },
  }),
]

export const posts: Declared[] = [
  rule<Posting>({
    on: post,
    when: (s) => s.message.exists(),
    refuse: { reason: 'no message {numbered}', fix: 'Name the message the write posted.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'no one posts as another', fix: 'Post as yourself.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.motion.eq(s.named).and(s.reply.eq(s.replying)),
    refuse: { reason: 'message {message} was posted otherwise than its payload names', fix: 'Name the motion and the message it answers.' },
  }),
  rule({
    on: post,
    sqlOnly: 'arrays: the mentions and links the table reads from its text, against the payload\'s, which a rule compares not, its terms scalars alone',
    refuse: { reason: 'message {message} was posted otherwise than its payload names', fix: 'Name the mentions and links its text gives.' },
  }),
]

export const carried: Declared[] = [
  rule<Citing>({ on: cites, when: (s) => s.id.exists(), refuse: noMotion }),
  rule<Citing>({
    on: cites,
    when: (s) => s.closed.exists(),
    refuse: { reason: 'motion {id} is not closed', fix: 'Close the motion first.' },
  }),
  rule({
    on: cites,
    sqlOnly: 'several records: the motion\'s tally over its counted roll\'s stances, by motion.passes',
    refuse: { reason: 'motion {id} does not pass by {method}', fix: 'Cite a motion that passed.' },
  }),
  rule({
    on: cites,
    sqlOnly: 'the log: the entry cella.cause() names, the motion\'s close, for an op cella.follows lets follow it of a kind motion.carries names',
    refuse: { reason: 'motion {id} carries out {op} only in its close', fix: 'Propose a motion that carries it, and close it.' },
  }),
  rule({
    on: cites,
    sqlOnly: 'the log: the close\'s effects of the op, against the motion\'s actions of the kinds it carries out',
    refuse: { reason: 'motion {id} carries {op} no more: entry {carrier} carried the last', fix: 'Propose a motion that carries it again, and close it.' },
  }),
]

export const mandated: Declared[] = [
  rule<Mandating>({ on: cites, when: (s) => s.id.exists(), refuse: noMotion }),
  rule({
    on: cites,
    sqlOnly: 'authority: the motion\'s circle holds a collective mandate for the write\'s power on the verdict date, scoped to cover the circle the write concerns, as circle.holds reads it',
    refuse: { reason: '{circle} holds no collective mandate for {power} covering {about}, which {op} needs', fix: 'Grant the circle the mandate by motion first.' },
  }),
]

export const adopts: Declared[] = [
  rule<Adopting>({ on: adopt, when: (s) => s.id.exists(), refuse: noMotion }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.action.eq('policy'),
    refuse: { reason: 'motion {id} adopts no policy as its action {numbered}', fix: 'Name an action of the motion that adopts a policy.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.until.gt(s.starts),
    refuse: { reason: 'action {step} of motion {id} would end on {until}, not after {starts}, the day it applies: a policy ends after the day it applies', fix: 'Adopt it while its end is still to come.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'several records: the policies of the circle in force the day it applies, by motion.replacement_flaw',
    refuse: { reason: 'action {step} of motion {id} does not replace {replacing}: {replacement}', fix: 'Replace a policy in force that no other replaced.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.policy.exists().and(s.policy.eq(s.named)),
    refuse: { reason: 'motion {id} adopted no policy {named} by this write', fix: 'Name the policy the write adopted.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.of.eq(s.circle).and(s.kind.eq(s.asked)).and(s.motion.eq(s.id)).and(s.number.eq(s.step)).and(s.hash.eq(s.worded)),
    refuse: { reason: 'policy {policy} is not the one motion {id} adopts', fix: 'Adopt the policy as its action words it.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.hex.eq(s.committed),
    refuse: { reason: 'the entry does not commit to policy {policy}\'s hash', fix: 'Commit to its hash.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.adopted.eq(s.today).and(s.applies.eq(s.starts)).and(s.ends.eq(s.until)).and(s.replaces.eq(s.replacing)),
    refuse: { reason: 'policy {policy} does not apply on the days motion {id} names', fix: 'Adopt it on the days its action names.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'several records: the policy it replaces, ending the day it applies',
    refuse: { reason: 'policy {replaces} does not end the day policy {policy} applies', fix: 'End the policy it replaces that day.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.protected.eq(s.protects),
    refuse: { reason: 'policy {policy} is not protected as motion {id} names', fix: 'Protect it as its action names.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.takes.eq(s.defaults),
    refuse: { reason: 'policy {policy} does not take the default motion {id} names', fix: 'Take the default its action names.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'several records: the default it takes, its wording and protection, by policy.takes_flaw',
    refuse: { reason: 'policy {policy} takes its default otherwise than that default reads: {defaulted}', fix: 'Word and protect it as the default reads.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'several records: the procedure protecting the policy it replaces against the motion\'s, by motion.protection_flaw',
    refuse: { reason: 'the policy it replaces is protected from motion {id}: {protection}', fix: 'Replace it by a motion decided as its protection asks.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'several records: the procedure a procedure policy makes, and its parties, against the terms it marks',
    refuse: { reason: 'policy {policy} makes no procedure on the terms it marks', fix: 'Make the procedure its values say.' },
  }),
]

export const ends: Declared[] = [
  rule<Ending>({ on: end, when: (s) => s.id.exists(), refuse: noMotion }),
  rule<Ending>({
    on: end,
    when: (s) => s.action.eq('end'),
    refuse: { reason: 'motion {id} ends no policy as its action {numbered}', fix: 'Name an action of the motion that ends a policy.' },
  }),
  rule<Ending>({
    on: end,
    when: (s) => s.policy.exists().and(s.policy.eq(s.named)),
    refuse: { reason: 'motion {id} ends no policy {named}', fix: 'Name the policy its action ends.' },
  }),
  rule<Ending>({
    on: end,
    when: (s) => s.of.eq(s.circle),
    refuse: { reason: 'policy {policy} is not {circle}\'s to end', fix: 'End a policy of the motion\'s circle.' },
  }),
  rule<Ending>({
    on: end,
    when: (s) => s.ends.eq(s.today).and(s.endedBy.eq(s.cite)).and(s.dated.eq(s.stamp)),
    refuse: { reason: 'the write did not end policy {policy}', fix: 'End it on the verdict date, by the motion\'s action.' },
  }),
  rule({
    on: end,
    sqlOnly: 'several records: the procedure protecting the policy against the motion\'s, by motion.protection_flaw',
    refuse: { reason: 'policy {policy} is protected from motion {id}: {protection}', fix: 'End it by a motion decided as its protection asks.' },
  }),
]

// Every rule of motion's guards, guard by guard.
export const rules: Declared[] = [
  ...closes,
  ...authored,
  ...proposes,
  ...balloted,
  ...decidesBy,
  ...sits,
  ...ownStance,
  ...onRoll,
  ...seals,
  ...posts,
  ...carried,
  ...mandated,
  ...adopts,
  ...ends,
]
