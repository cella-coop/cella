import { rule, type Day } from '@cella/org-models'
import type { State } from './proposal.ts'

// Proposal's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/003-guards.sql` are the
// authority, run by the notary; its pg driver lists them and compiles
// each rule to the `WHEN` its guard refuses under, and its conformance
// test holds the two equal, and refusing and allowing alike. A guard
// judges a write as it leaves the proposal, so a rule reads that, the
// payload and who wrote it when. Who authors a proposal reads its authors
// and the seats of the circle that authors it jointly: those rules are
// SQL's alone.

// What proposal's guards judge: the proposal the payload names, as the
// write leaves it, every field of it null where there is none; what the
// payload names; and the records a write made beside it.
export interface Proposed {
  id: string | null
  state: State | null
  created: Day | null
  circle: string | null
  joint: string | null
  opened: Day | null
  ended: Day | null
  motion: string | null
  adopted: number | null
  // What the payload names: the circle and the joint author of a draft,
  // the revision and its hash, the day it opened or ended, the day an
  // added author joined, and the motion that adopts it and the day it
  // did.
  inCircle: string | null
  byJoint: string | null
  revision: number | null
  hash: string | null
  opens: Day | null
  ends: Day | null
  joins: Day | null
  byMotion: string | null
  adopts: Day | null
  // A draft's drafter among its authors, and its joint author among the
  // circles, where they are.
  drafter: string | null
  circled: string | null
  // The revision the payload names, its hash in hex, its day and its
  // hash, and the hash of the one before it.
  saved: number | null
  savedHash: string | null
  revised: Day | null
  text: string | null
  prior: string | null
  // The proposal's revisions.
  revisions: { n: number }[]
  // The person an author adds, where the coop knows them, and the day
  // they joined its authors.
  known: string | null
  added: Day | null
  actor: string | null
  today: Day
}

const draft = 'proposal:proposal:draft'
const save = 'proposal:body:save'
const revise = 'proposal:proposal:revise'
const publish = 'proposal:proposal:publish'
const withdraw = 'proposal:proposal:withdraw'
const add = 'proposal:author:add'
const adopt = 'proposal:proposal:adopt'

// In the order each guard tries them: the first that refuses says why.
const proposing = [
  rule<Proposed>({
    on: [draft, save, revise, publish, withdraw, add, adopt],
    when: (s) => s.id.exists(),
    refuse: { reason: 'no such proposal', fix: 'Name a proposal the coop holds.' },
  }),
  rule<Proposed>({
    on: [save, revise, add],
    when: (s) => s.state.in(['adopted', 'withdrawn']).not(),
    refuse: { reason: 'an adopted or withdrawn proposal\'s text is final', fix: 'Take it further in a new proposal.' },
  }),
  rule({
    on: [save, revise, publish, withdraw, add],
    sqlOnly: 'several records: the proposal\'s authors, and the seats of the circle that authors it jointly on the day, by proposal.authored',
    refuse: { reason: 'only a proposal\'s authors change it', fix: 'Ask one of them to add you as an author.' },
  }),
  rule<Proposed>({
    on: draft,
    when: (s) =>
      s.state
        .eq('draft')
        .and(s.created.eq(s.today))
        .and(s.circle.eq(s.inCircle))
        .and(s.joint.eq(s.byJoint))
        .and(s.drafter.exists()),
    refuse: { reason: 'the proposal was drafted otherwise than its payload names', fix: 'Draft it as its first author, in the circle you name.' },
  }),
  rule<Proposed>({
    on: draft,
    when: (s) => s.joint.exists().not().or(s.circled.exists()),
    refuse: { reason: 'a proposal is authored jointly by a circle, not a role', fix: 'Name its circle, or none.' },
  }),
  rule({
    on: draft,
    sqlOnly: 'several records: the drafter\'s seats in the circle that authors it jointly on the day, by circle_person.sits_in',
    refuse: { reason: 'a proposal a circle authors jointly is drafted by one of its seats', fix: 'Draft it as its authors alone, or ask someone seated there.' },
  }),
  rule({
    on: save,
    sqlOnly: 'several records: each contributor the save names against the proposal\'s authors, by proposal.authored',
    refuse: { reason: 'a body\'s save names a contributor who is no author', fix: 'Add them as an author, or save without their edits.' },
  }),
  rule<Proposed>({
    on: revise,
    when: (s) => s.revision.exists(),
    refuse: { reason: 'the proposal has no text yet', fix: 'Write it in its body before saving a revision.' },
  }),
  rule<Proposed>({
    on: revise,
    when: (s) => s.saved.exists().and(s.savedHash.eq(s.hash)).and(s.revised.eq(s.today)),
    refuse: { reason: 'the revision was saved otherwise than its payload names', fix: 'Save the revision the payload numbers.' },
  }),
  rule<Proposed>({
    on: revise,
    when: (s) => s.prior.ne(s.text),
    refuse: { reason: 'the revision holds the text the one before it holds', fix: 'Change its text before saving a revision.' },
  }),
  rule<Proposed>({
    on: publish,
    when: (s) => s.opens.exists().or(s.state.ne('open')),
    refuse: { reason: 'the proposal is published already', fix: 'It is open for discussion.' },
  }),
  rule<Proposed>({
    on: publish,
    when: (s) => s.opens.exists(),
    refuse: { reason: 'the proposal was not published', fix: 'Publish a draft.' },
  }),
  rule<Proposed>({
    on: publish,
    when: (s) => s.revisions.count().ne(0),
    refuse: { reason: 'the proposal has no revision yet', fix: 'Save one of its text, which a motion can weigh, before publishing it.' },
  }),
  rule<Proposed>({
    on: publish,
    when: (s) => s.state.eq('open').and(s.opened.eq(s.today)).and(s.opened.eq(s.opens)),
    refuse: { reason: 'the proposal was published otherwise than its payload names', fix: 'Publish it on its day.' },
  }),
  rule<Proposed>({
    on: withdraw,
    when: (s) => s.ends.exists().or(s.state.ne('adopted')),
    refuse: { reason: 'an adopted proposal stands', fix: 'A later motion may decide otherwise.' },
  }),
  rule<Proposed>({
    on: withdraw,
    when: (s) => s.ends.exists(),
    refuse: { reason: 'the proposal was not withdrawn', fix: 'Withdraw a proposal not yet adopted.' },
  }),
  rule<Proposed>({
    on: withdraw,
    when: (s) => s.state.eq('withdrawn').and(s.ended.eq(s.today)).and(s.ended.eq(s.ends)),
    refuse: { reason: 'the proposal was withdrawn otherwise than its payload names', fix: 'Withdraw it on its day.' },
  }),
  rule<Proposed>({
    on: add,
    when: (s) => s.known.exists(),
    refuse: { reason: 'the person named is no one the coop knows', fix: 'Add someone the picker offers.' },
  }),
  rule<Proposed>({
    on: add,
    when: (s) => s.joins.exists(),
    refuse: { reason: 'the person named is an author already', fix: 'Add someone who is not.' },
  }),
  rule<Proposed>({
    on: add,
    when: (s) => s.added.eq(s.today),
    refuse: { reason: 'the author was added otherwise than its payload names', fix: 'Add them on its day.' },
  }),
  rule<Proposed>({
    on: adopt,
    when: (s) => s.adopts.exists().or(s.state.ne('draft')),
    refuse: { reason: 'a draft is published before a motion adopts it', fix: 'Its authors publish it first.' },
  }),
  rule<Proposed>({
    on: adopt,
    when: (s) => s.adopts.exists().or(s.state.ne('adopted')),
    refuse: { reason: 'the proposal was adopted already', fix: 'It stands as adopted.' },
  }),
  rule<Proposed>({
    on: adopt,
    when: (s) => s.adopts.exists().or(s.state.ne('withdrawn')),
    refuse: { reason: 'a withdrawn proposal is adopted by no motion', fix: 'Adopt a new proposal.' },
  }),
  rule<Proposed>({
    on: adopt,
    when: (s) => s.adopts.exists(),
    refuse: { reason: 'the proposal has no such revision to adopt', fix: 'Adopt a revision it holds.' },
  }),
  rule<Proposed>({
    on: adopt,
    when: (s) =>
      s.state.eq('adopted').and(s.ended.eq(s.today)).and(s.motion.eq(s.byMotion)).and(s.adopted.eq(s.revision)),
    refuse: { reason: 'the proposal was adopted otherwise than its payload names', fix: 'Adopt it at the revision the motion weighed.' },
  }),
]

// What a thread's guards judge (`server/drivers/pg/006-comments.sql`): the
// comment the payload names, as the write leaves it, every field of it
// null where there is none, and what the payload names.
export interface Commented {
  comment: number | null
  // The parent of the comment it replies to, where it replies to a
  // reply.
  grandparent: number | null
  // The first person the payload mentions whom the coop does not know.
  stranger: string | null
  author: string | null
  // The comment's proposal, parent and text, and those the payload names.
  proposal: string | null
  parent: number | null
  text: string | null
  named: string | null
  namedParent: number | null
  namedText: string | null
  // The reaction the payload names, whether it turns it on, and whether
  // the actor's reaction is there after the write; and whether its
  // circle has reactions on or off.
  emoji: string | null
  turned: boolean | null
  reacted: boolean
  reactions: string | null
  actor: string | null
}

const post = 'proposal:comment:post'
const resolve = 'proposal:comment:resolve'
const react = 'proposal:comment:react'

// A thread's, in the order each guard tries them.
const threads = [
  rule<Commented>({
    on: [post, resolve, react],
    when: (s) => s.comment.exists(),
    refuse: { reason: 'no such comment', fix: 'Name a comment the proposal holds.' },
  }),
  rule<Commented>({
    on: post,
    when: (s) => s.grandparent.exists().not(),
    refuse: { reason: 'a reply answers a root', fix: 'Reply to its root.' },
  }),
  rule<Commented>({
    on: post,
    when: (s) => s.stranger.exists().not(),
    refuse: { reason: 'a mention names no one the coop knows', fix: 'Mention someone the picker offers.' },
  }),
  rule<Commented>({
    on: post,
    when: (s) => s.author.eq(s.actor),
    refuse: { reason: 'a comment is its author\'s own', fix: 'Post as yourself.' },
  }),
  rule<Commented>({
    on: post,
    when: (s) => s.proposal.eq(s.named).and(s.parent.eq(s.namedParent)).and(s.text.eq(s.namedText)),
    refuse: { reason: 'the comment was posted otherwise than its payload names', fix: 'Post the comment the payload names.' },
  }),
  rule({
    on: post,
    sqlOnly: 'several records: the comment\'s mentions, in order, against those its payload names',
    refuse: { reason: 'the comment was posted otherwise than its payload names', fix: 'Mention whom its text names, in order.' },
  }),
  rule<Commented>({
    on: resolve,
    when: (s) => s.parent.exists().not(),
    refuse: { reason: 'only a root is resolved', fix: 'Resolve its root.' },
  }),
  rule<Commented>({
    on: react,
    when: (s) => s.emoji.exists().and(s.emoji.in(['👍', '❤️', '😄', '🎉', '👀', '🙏'])),
    refuse: { reason: 'a reaction is one of the six', fix: 'React with one of 👍 ❤️ 😄 🎉 👀 🙏.' },
  }),
  rule<Commented>({
    on: react,
    when: (s) => s.reactions.ne('off'),
    refuse: { reason: 'reactions are off in the comment\'s circle', fix: 'A rule turning them on, adopted by motion, lets a comment take them.' },
  }),
  rule<Commented>({
    on: react,
    when: (s) => s.turned.exists(),
    refuse: { reason: 'a reaction is on or off', fix: 'Turn it on or off.' },
  }),
  rule<Commented>({
    on: react,
    when: (s) => s.turned.eq(s.reacted),
    refuse: { reason: 'the reaction is not as its payload names', fix: 'Turn the reaction the payload names.' },
  }),
]

// Every rule of proposal's guards, in the order each tries them.
export const rules = [...proposing, ...threads]
