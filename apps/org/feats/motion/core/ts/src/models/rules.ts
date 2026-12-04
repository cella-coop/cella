import { rule, type Day, type Declared } from '@cella/org-models'

// Motion's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `core/sql/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the motion, so a rule reads that, the payload and who wrote it
// when. Several guards judge one command here, each by its own rules, so
// they are declared guard by guard, `byGuard`, each list in the order its
// guard tries them: the first that refuses says why. What a motion's
// roll, its actions, its circle's mandates and the policies in force
// hold reads several records, and whether the actor sits in a circle is
// authority: those rules are SQL's alone.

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

// What `motion.closes` judges: the motion the payload names, as the
// close leaves it, every field of it null where there is none.
export interface Closing {
  id: string | null
  closed: Day | null
  deadline: Day | null
  today: Day
}

// What `motion.authored` judges: the motion the payload names, the
// author the payload names it proposed as, and what kind of grantee its
// author is, a circle or a role.
export interface Authoring {
  id: string | null
  author: string | null
  named: string | null
  circle: string | null
  kind: 'circle' | 'role' | null
}

// What `motion.proposes` judges: the motion the payload names, as the
// proposal leaves it, its actions, and how many the payload names.
export interface Proposing {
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
// motion's procedure, both null for a procedure built in.
export interface Deciding {
  applies: Day | null
  ends: Day | null
  today: Day
}

// What `motion.sits`, `motion.carried` and `motion.mandated` judge first:
// the motion the payload names, and whether it closed.
export interface Citing {
  id: string | null
  closed: Day | null
}

// What `motion.own_stance` judges: the member the stance is given as,
// and who gives it.
export interface Standing {
  member: string | null
  actor: string | null
}

// What `motion.on_roll` judges: the member's place on the motion's
// roll, null where they hold none.
export interface Rolled {
  roll: string | null
}

// What `motion.seals` judges: whether the motion is taken by secret
// ballot, and whether the stance is logged by its commitment.
export interface Sealing {
  secret: boolean
  committed: boolean
}

// What `motion.posts` judges: the message the payload names, as the post
// leaves it, the motion and the message it answers as the payload names
// them, and who posts it.
export interface Posting {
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
}

// What `motion.ends` judges: the cited motion, its action the payload
// numbers, and the policy that action names, as the end leaves it.
export interface Ending {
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
}

const noMotion = { reason: 'no such motion', fix: 'Name a motion the coop holds.' }
const unseated = {
  reason: 'the actor holds no seat in the motion\'s circle',
  fix: 'Take a seat in its circle first.',
}

// Each guard's rules, in the order it tries them.
export const byGuard: Record<string, Declared[]> = {
  'motion.closes': [
    rule<Closing>({ on: close, when: (s) => s.id.exists(), refuse: noMotion }),
    rule<Closing>({
      on: close,
      when: (s) => s.closed.eq(s.today),
      refuse: { reason: 'the write did not close the motion on its day', fix: 'Close an open motion.' },
    }),
    rule<Closing>({
      on: close,
      when: (s) => s.closed.ge(s.deadline),
      refuse: { reason: 'the motion is open until its deadline', fix: 'Close it on its deadline or after.' },
    }),
  ],
  'motion.authored': [
    rule<Authoring>({ on: propose, when: (s) => s.id.exists(), refuse: noMotion }),
    rule<Authoring>({
      on: propose,
      when: (s) => s.author.eq(s.named),
      refuse: { reason: 'the motion is proposed as another than its payload names', fix: 'Name the author it is proposed as.' },
    }),
    rule<Authoring>({
      on: propose,
      when: (s) => s.author.eq(s.circle).or(s.kind.ne('circle')),
      refuse: { reason: 'a motion is proposed as its circle or a role, not another circle', fix: 'Propose it as its circle, or as a role you hold.' },
    }),
    rule({
      on: propose,
      sqlOnly: 'several records: the proposer\'s tenures of the role it is proposed as, on the verdict date, in circle.tenure',
      refuse: { reason: 'the role it is proposed as is held by no tenure of the proposer\'s that day', fix: 'Propose it as its circle, or as a role you hold that day.' },
    }),
  ],
  'motion.proposes': [
    rule<Proposing>({ on: propose, when: (s) => s.id.exists(), refuse: noMotion }),
    rule<Proposing>({
      on: propose,
      when: (s) => s.proposed.eq(s.today).and(s.closed.exists().not()),
      refuse: { reason: 'the write did not propose the motion', fix: 'Propose a new motion.' },
    }),
    rule<Proposing>({
      on: propose,
      when: (s) => s.deadline.gt(s.proposed),
      refuse: { reason: 'a motion\'s deadline comes after the day it is proposed', fix: 'Set a later deadline.' },
    }),
    rule<Proposing>({
      on: propose,
      when: (s) => s.actions.count().eq(s.named),
      refuse: { reason: 'the motion decides otherwise than its payload names', fix: 'Propose it with the actions it decides.' },
    }),
  ],
  'motion.balloted': [
    rule<Balloting>({
      on: propose,
      when: (s) => s.id.exists().not().or(s.ballot.eq(s.named)),
      refuse: { reason: 'the motion is taken by another ballot than its payload names', fix: 'Name the ballot it is taken by.' },
    }),
  ],
  'motion.decides_by': [
    rule<Deciding>({
      on: propose,
      when: (s) => s.applies.le(s.today).and(s.ends.gt(s.today)),
      refuse: { reason: 'the motion\'s procedure is in no policy in force', fix: 'Put it to a procedure in force today.' },
    }),
  ],
  'motion.sits': [
    rule<Citing>({ on: [propose, close, post], when: (s) => s.id.exists(), refuse: noMotion }),
    rule({
      on: [propose, close, post],
      sqlOnly: 'authority: the actor\'s seat that counts in the motion\'s circle, or for a post in the circle its procedure consults, as circle_person reads it',
      refuse: unseated,
    }),
  ],
  'motion.own_stance': [
    rule<Standing>({
      on: vote,
      when: (s) => s.member.eq(s.actor),
      refuse: { reason: 'no one votes for another', fix: 'Give your own stance.' },
    }),
  ],
  'motion.on_roll': [
    rule<Rolled>({
      on: vote,
      when: (s) => s.roll.exists(),
      refuse: { reason: 'the member is not on the motion\'s roll', fix: 'Vote on a motion whose roll you are on.' },
    }),
    rule({
      on: vote,
      sqlOnly: 'authority: whether the member\'s seat counts in the motion\'s circle on the verdict date, as circle_person.counts reads it',
      refuse: { reason: 'the member may sit in the motion\'s circle no longer', fix: 'Vote from a seat that counts.' },
    }),
  ],
  'motion.seals': [
    rule<Sealing>({
      on: vote,
      when: (s) => s.secret.eq(false).or(s.committed.eq(true)),
      refuse: { reason: 'a stance on a secret ballot is logged by its commitment alone', fix: 'Commit to the stance.' },
    }),
    rule<Sealing>({
      on: vote,
      when: (s) => s.secret.eq(true).or(s.committed.eq(false)),
      refuse: { reason: 'a stance on an open ballot is logged as given', fix: 'Give the stance as it is.' },
    }),
  ],
  'motion.posts': [
    rule<Posting>({
      on: post,
      when: (s) => s.message.exists(),
      refuse: { reason: 'no such message', fix: 'Name the message the write posted.' },
    }),
    rule<Posting>({
      on: post,
      when: (s) => s.member.eq(s.actor),
      refuse: { reason: 'no one posts as another', fix: 'Post as yourself.' },
    }),
    rule<Posting>({
      on: post,
      when: (s) => s.motion.eq(s.named).and(s.reply.eq(s.replying)),
      refuse: { reason: 'the message was posted otherwise than its payload names', fix: 'Name the motion and the message it answers.' },
    }),
    rule({
      on: post,
      sqlOnly: 'arrays: the mentions and links the table reads from its text, against the payload\'s, which a rule compares not, its terms scalars alone',
      refuse: { reason: 'the message was posted otherwise than its payload names', fix: 'Name the mentions and links its text gives.' },
    }),
  ],
  'motion.carried': [
    rule<Citing>({ on: cites, when: (s) => s.id.exists(), refuse: noMotion }),
    rule<Citing>({
      on: cites,
      when: (s) => s.closed.exists(),
      refuse: { reason: 'the cited motion is not closed', fix: 'Close the motion first.' },
    }),
    rule({
      on: cites,
      sqlOnly: 'several records: the motion\'s tally over its counted roll\'s stances, by motion.passes',
      refuse: { reason: 'the cited motion does not pass', fix: 'Cite a motion that passed.' },
    }),
  ],
  'motion.mandated': [
    rule<Citing>({ on: cites, when: (s) => s.id.exists(), refuse: noMotion }),
    rule({
      on: cites,
      sqlOnly: 'authority: the motion\'s circle holds a collective mandate for the write\'s power on the verdict date, as circle.holds reads it',
      refuse: { reason: 'the motion\'s circle holds no collective mandate for the write\'s power', fix: 'Grant the circle the mandate by motion first.' },
    }),
  ],
  'motion.adopts': [
    rule<Adopting>({ on: adopt, when: (s) => s.id.exists(), refuse: noMotion }),
    rule<Adopting>({
      on: adopt,
      when: (s) => s.action.eq('policy'),
      refuse: { reason: 'the motion adopts no policy as the action named', fix: 'Name an action of the motion that adopts a policy.' },
    }),
    rule<Adopting>({
      on: adopt,
      when: (s) => s.until.gt(s.starts),
      refuse: { reason: 'a policy ends after the day it applies', fix: 'Adopt it while its end is still to come.' },
    }),
    rule({
      on: adopt,
      sqlOnly: 'several records: the policies of the circle in force the day it applies, by motion.replacement_flaw',
      refuse: { reason: 'the policy it replaces is not its to replace', fix: 'Replace a policy in force that no other replaced.' },
    }),
    rule<Adopting>({
      on: adopt,
      when: (s) => s.policy.exists().and(s.policy.eq(s.named)),
      refuse: { reason: 'the write adopted no policy the payload names', fix: 'Name the policy the write adopted.' },
    }),
    rule<Adopting>({
      on: adopt,
      when: (s) => s.of.eq(s.circle).and(s.kind.eq(s.asked)).and(s.motion.eq(s.id)).and(s.number.eq(s.step)).and(s.hash.eq(s.worded)),
      refuse: { reason: 'the policy is not the one the motion adopts', fix: 'Adopt the policy as its action words it.' },
    }),
    rule<Adopting>({
      on: adopt,
      when: (s) => s.hex.eq(s.committed),
      refuse: { reason: 'the entry does not commit to the policy\'s hash', fix: 'Commit to its hash.' },
    }),
    rule<Adopting>({
      on: adopt,
      when: (s) => s.adopted.eq(s.today).and(s.applies.eq(s.starts)).and(s.ends.eq(s.until)).and(s.replaces.eq(s.replacing)),
      refuse: { reason: 'the policy does not apply on the days the motion names', fix: 'Adopt it on the days its action names.' },
    }),
    rule({
      on: adopt,
      sqlOnly: 'several records: the policy it replaces, ending the day it applies',
      refuse: { reason: 'the policy it replaces does not end the day it applies', fix: 'End the policy it replaces that day.' },
    }),
    rule<Adopting>({
      on: adopt,
      when: (s) => s.protected.eq(s.protects),
      refuse: { reason: 'the policy is not protected as the motion names', fix: 'Protect it as its action names.' },
    }),
    rule<Adopting>({
      on: adopt,
      when: (s) => s.takes.eq(s.defaults),
      refuse: { reason: 'the policy does not take the default the motion names', fix: 'Take the default its action names.' },
    }),
    rule({
      on: adopt,
      sqlOnly: 'several records: the default it takes, its wording and protection, by policy.takes_flaw',
      refuse: { reason: 'the policy takes its default otherwise than that default reads', fix: 'Word and protect it as the default reads.' },
    }),
    rule({
      on: adopt,
      sqlOnly: 'several records: the procedure protecting the policy it replaces against the motion\'s, by motion.protection_flaw',
      refuse: { reason: 'the policy it replaces is protected from the motion', fix: 'Replace it by a motion decided as its protection asks.' },
    }),
    rule({
      on: adopt,
      sqlOnly: 'several records: the procedure a procedure policy makes, and its parties, against the terms it marks',
      refuse: { reason: 'the policy makes no procedure on the terms it marks', fix: 'Make the procedure its values say.' },
    }),
  ],
  'motion.ends': [
    rule<Ending>({ on: end, when: (s) => s.id.exists(), refuse: noMotion }),
    rule<Ending>({
      on: end,
      when: (s) => s.action.eq('end'),
      refuse: { reason: 'the motion ends no policy as the action named', fix: 'Name an action of the motion that ends a policy.' },
    }),
    rule<Ending>({
      on: end,
      when: (s) => s.policy.exists().and(s.policy.eq(s.named)),
      refuse: { reason: 'the motion ends no policy the payload names', fix: 'Name the policy its action ends.' },
    }),
    rule<Ending>({
      on: end,
      when: (s) => s.of.eq(s.circle),
      refuse: { reason: 'the policy is not the motion\'s circle\'s to end', fix: 'End a policy of the motion\'s circle.' },
    }),
    rule<Ending>({
      on: end,
      when: (s) => s.ends.eq(s.today).and(s.endedBy.eq(s.cite)).and(s.dated.eq(s.stamp)),
      refuse: { reason: 'the write did not end the policy', fix: 'End it on the verdict date, by the motion\'s action.' },
    }),
    rule({
      on: end,
      sqlOnly: 'several records: the procedure protecting the policy against the motion\'s, by motion.protection_flaw',
      refuse: { reason: 'the policy is protected from the motion', fix: 'End it by a motion decided as its protection asks.' },
    }),
  ],
}

// Every rule of motion's guards, guard by guard.
export const rules: Declared[] = Object.values(byGuard).flat()
