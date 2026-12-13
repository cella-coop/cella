import { rule, type Day } from '@cella/org-models'

// Motion-proposal's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by the
// notary; its pg driver lists them and compiles each rule to the `WHEN`
// its guard refuses under, and its conformance test holds the two equal,
// and refusing and allowing alike. A guard judges a write as it leaves
// the record, so a rule reads that, the payload and who wrote it when.
// What a motion's other actions, stances, options and roll hold, and
// whether the actor holds a seat, read several records or are authority:
// those rules are SQL's alone.

// What `considers` judges: the motion and the consideration the payload
// names, as the write leaves them, every field null where there is none.
export interface Considering {
  motion: string | null
  closed: Day | null
  // The day the payload names it weighed, as written.
  considered: string | null
  // The consideration, by its motion, its revision, its day and circle.
  consideration: string | null
  weighed: number | null
  on: Day | null
  held: string | null
  // The revision, the day as a day, and the circle the payload names, and
  // the motion's circle.
  revision: number | null
  dated: Day | null
  named: string | null
  circle: string | null
  today: Day
}

// What `adopts` judges: the motion the adoption cites, and what it adopts.
export interface Adopting {
  motion: string | null
  // The choice, where the motion is one, and the proposal and revision
  // its count adopts.
  choice: string | null
  chosen: string | null
  chosenAt: number | null
  // The proposal the motion adopts by its `proposal` action, by its
  // motion, and the revision it adopts.
  adopted: string | null
  adopts: number | null
  // The proposal and revision the payload names.
  proposal: string | null
  revision: number | null
}

// What `casts` judges: the motion the payload names, its choice, and the
// ballot the write cast.
export interface Casting {
  motion: string | null
  closed: Day | null
  circle: string | null
  choice: string | null
  member: string | null
  actor: string | null
  // Whether the motion is a secret ballot, and whether the payload logs
  // the ballot by its commitment.
  secret: boolean
  committed: boolean
  // The ballot at the payload's receipt: its receipt, motion, member, day
  // and circle.
  ballot: number | null
  cast: string | null
  voter: string | null
  at: Day | null
  held: string | null
  today: Day
}

// What `copies` judges: the choices the write copied from the rule the
// payload names, and that rule.
export interface Copying {
  policy: string | null
  adopted: Day | null
  from: Day | null
  circle: string | null
  method: string | null
  credits: number | null
  // When the rule applies from and its circle, in the policy register.
  applies: Day | null
  owner: string | null
  // The method and the voice credits the rule marks, by `marked_by`.
  marked: string | null
  markedCredits: number | null
  today: Day
}

const consider = 'motion-proposal:proposal:consider'
const adopt = 'proposal:proposal:adopt'
const cast = 'motion-proposal:ballot:cast'
const copy = 'motion-proposal:choices:adopt'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Considering>({
    on: consider,
    when: (s) => s.motion.exists(),
    refuse: { reason: 'no such motion', fix: 'Name a motion the coop holds.' },
  }),
  rule<Considering>({
    on: consider,
    when: (s) => s.closed.exists().not(),
    refuse: { reason: 'the motion closed', fix: 'Weigh the proposal on a later motion.' },
  }),
  rule({
    on: consider,
    sqlOnly: 'several records: the stances given on the motion',
    refuse: { reason: 'the motion has stances given, so what it weighs is fixed', fix: 'Weigh the proposal on a new motion.' },
  }),
  rule({
    on: consider,
    sqlOnly: 'authority: whether the actor holds a seat in the motion\'s circle on the day, by circle_person.sits_in',
    refuse: { reason: 'a proposal is weighed by someone seated in the motion\'s circle', fix: 'Ask someone seated there.' },
  }),
  rule({
    on: consider,
    sqlOnly: 'several records: the motion\'s actions, a choice among them',
    refuse: { reason: 'the motion is no choice', fix: 'Weigh several proposals as a choice among them.' },
  }),
  rule<Considering>({
    on: consider,
    when: (s) => s.considered.exists().and(s.considered.ne('')),
    refuse: { reason: 'the payload names no day the motion weighs the proposal', fix: 'Name the day it is weighed.' },
  }),
  rule({
    on: consider,
    sqlOnly: 'several records: the motion\'s considerations of the proposal',
    refuse: { reason: 'the motion weighs the proposal already', fix: 'Weigh another proposal.' },
  }),
  rule({
    on: consider,
    sqlOnly: 'several records: the proposal, its revisions and the motions weighing it, by weigh_flaw',
    refuse: { reason: 'the proposal may not be weighed at that revision', fix: 'Weigh a published proposal at its latest revision, weighed by no other open motion.' },
  }),
  rule<Considering>({
    on: consider,
    when: (s) =>
      s.consideration.exists()
        .and(s.weighed.eq(s.revision))
        .and(s.on.eq(s.today))
        .and(s.on.eq(s.dated))
        .and(s.held.eq(s.circle))
        .and(s.named.exists().not().or(s.circle.eq(s.named))),
    refuse: { reason: 'the motion weighs the proposal otherwise than its payload names', fix: 'Weigh it at the revision, on the day and in the circle the payload names.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.motion.exists(),
    refuse: { reason: 'no such motion is cited', fix: 'Cite the motion that adopts the proposal.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.choice.exists().not().or(s.chosen.eq(s.proposal).and(s.chosenAt.eq(s.revision))),
    refuse: { reason: 'the choice\'s count adopts another proposal or revision', fix: 'Adopt the one its count chose.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.choice.exists().or(s.adopted.exists()),
    refuse: { reason: 'the motion does not adopt the proposal', fix: 'Cite the motion that adopts it.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.choice.exists().or(s.adopts.eq(s.revision)),
    refuse: { reason: 'the motion adopts another revision of the proposal', fix: 'Adopt the revision it names.' },
  }),
  rule<Casting>({
    on: cast,
    when: (s) => s.motion.exists(),
    refuse: { reason: 'no such motion', fix: 'Name a motion the coop holds.' },
  }),
  rule<Casting>({
    on: cast,
    when: (s) => s.closed.exists().not(),
    refuse: { reason: 'the motion closed', fix: 'Cast a ballot on an open motion.' },
  }),
  rule<Casting>({
    on: cast,
    when: (s) => s.choice.exists(),
    refuse: { reason: 'the motion is no choice among proposals', fix: 'Give a stance on it.' },
  }),
  rule({
    on: cast,
    sqlOnly: 'several records: the options the choice weighs',
    refuse: { reason: 'a choice weighs two proposals or more', fix: 'Weigh each before its first ballot.' },
  }),
  rule<Casting>({
    on: cast,
    // As `motion.own_stance` judges it, which says nothing where there is
    // no actor.
    when: (s) => s.actor.exists().not().or(s.member.eq(s.actor)),
    refuse: { reason: 'a member casts their own ballot', fix: 'Sign in as the member who casts it.' },
  }),
  rule({
    on: cast,
    sqlOnly: 'several records: the motion\'s roll, and authority: whether the member\'s seat counts on the day, by motion.on_roll',
    refuse: { reason: 'the member is not on the motion\'s roll, or sits in its circle no longer', fix: 'Cast a ballot as a member on its roll.' },
  }),
  rule<Casting>({
    on: cast,
    when: (s) => s.secret.eq(true).and(s.committed.eq(false)).not(),
    refuse: { reason: 'a secret ballot is logged by its commitment alone', fix: 'Log it by its commitment.' },
  }),
  rule<Casting>({
    on: cast,
    when: (s) => s.secret.eq(false).and(s.committed.eq(true)).not(),
    refuse: { reason: 'an open ballot is logged as cast', fix: 'Log its marks as cast.' },
  }),
  rule<Casting>({
    on: cast,
    when: (s) => s.ballot.exists().and(s.cast.eq(s.motion)).and(s.voter.eq(s.member)).and(s.at.eq(s.today)).and(s.held.eq(s.circle)),
    refuse: { reason: 'the ballot is cast otherwise than its payload names', fix: 'Cast it on the motion, as the member, on the day and in the circle the payload names.' },
  }),
  rule({
    on: cast,
    sqlOnly: 'the ballot\'s marks, a JSON document, against the payload\'s, compared as jsonb, which no rule\'s value is',
    refuse: { reason: 'the ballot\'s marks are not those its payload names', fix: 'Cast the marks the payload names.' },
  }),
  rule({
    on: cast,
    sqlOnly: 'several records: the ballot\'s marks against the choice\'s options and method, by ballot_flaw, its ELSE',
    refuse: { reason: 'the ballot\'s marks are not ones its method takes', fix: 'Mark the options as its method asks.' },
  }),
  rule<Copying>({
    on: copy,
    when: (s) => s.policy.exists(),
    refuse: { reason: 'no choices copy the rule', fix: 'Copy the rule the payload names.' },
  }),
  rule<Copying>({
    on: copy,
    when: (s) =>
      s.adopted.eq(s.today)
        .and(s.applies.eq(s.from))
        .and(s.owner.eq(s.circle))
        .and(s.method.eq(s.marked))
        .and(s.credits.eq(s.markedCredits)),
    refuse: { reason: 'the rule is not copied as it marks its choices', fix: 'Copy its method and voice credits, its day and circle, on the day.' },
  }),
]
