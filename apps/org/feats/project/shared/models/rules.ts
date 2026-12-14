import { rule } from '@cella/org-models'

// Project's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the record, so a rule reads that, the payload and who wrote it.
// Whether a mention names someone the coop knows, whether a comment's
// mentions are those its payload names, whether its circle turned
// reactions off and whether a reaction is on read several records: those
// rules are SQL's alone.

// What `project.budgets` judges: the project the payload names, as the
// write leaves it, every field of it null where there is none.
export interface Budgeting {
  id: string | null
  // Its budget, and the payload's, in minor units.
  budget: number | null
  amount: number | null
}

// What `project.posts` judges: the comment the payload names, as the
// write leaves it, and the payload, every field of the comment null where
// there is none.
export interface Posting {
  comment: number | null
  author: string | null
  project: string | null
  parent: number | null
  text: string | null
  // The comment its parent replies to, where its parent is a reply.
  above: number | null
  // What the payload names.
  named: string | null
  answers: number | null
  wrote: string | null
  actor: string | null
}

// What `project.resolves` judges: the comment the payload names, every
// field of it null where there is none.
export interface Resolving {
  comment: number | null
  parent: number | null
}

// What `project.reacts` judges: the comment the payload names, and the
// reaction and whether it is turned on, as the payload names them.
export interface Reacting {
  comment: number | null
  emoji: string | null
  turned: boolean | null
}

const budget = 'project:project:budget'
const post = 'project:comment:post'
const resolve = 'project:comment:resolve'
const react = 'project:comment:react'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Budgeting>({
    on: budget,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no such project', fix: 'Name a project the coop holds.' },
  }),
  rule<Budgeting>({
    on: budget,
    when: (s) => s.budget.eq(s.amount),
    refuse: { reason: 'the write did not set the budget it names', fix: 'Set the budget the payload names.' },
  }),
  rule<Posting | Resolving | Reacting>({
    on: [post, resolve, react],
    when: (s) => s.comment.exists(),
    refuse: { reason: 'no such comment', fix: 'Name a comment on the project.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.above.exists().not(),
    refuse: { reason: 'the comment replies to a reply', fix: 'Reply to its root.' },
  }),
  rule({
    on: post,
    sqlOnly: 'several records: the people the coop knows, against each mention',
    refuse: { reason: 'a mention names no one the coop knows', fix: 'Mention someone the picker offers.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.author.eq(s.actor),
    refuse: { reason: 'the comment is not its actor\'s own', fix: 'Post it as yourself.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.project.eq(s.named).and(s.parent.eq(s.answers)).and(s.text.eq(s.wrote)),
    refuse: { reason: 'the comment was posted otherwise than its payload names', fix: 'Post the comment the payload names.' },
  }),
  rule({
    on: post,
    sqlOnly: 'several records: the comment\'s mentions, in order, against those its payload names',
    refuse: { reason: 'the comment was posted otherwise than its payload names', fix: 'Post the comment the payload names.' },
  }),
  rule<Resolving>({
    on: resolve,
    when: (s) => s.parent.exists().not(),
    refuse: { reason: 'the comment is a reply', fix: 'Resolve its root.' },
  }),
  rule<Reacting>({
    on: react,
    when: (s) => s.emoji.exists().and(s.emoji.in(['👍', '❤️', '😄', '🎉', '👀', '🙏'])),
    refuse: { reason: 'the reaction is not one of the six', fix: 'React with one of the six.' },
  }),
  rule({
    on: react,
    sqlOnly: 'several records: the rules adopted in the comment\'s circle, read by circle.setting_of',
    refuse: { reason: 'reactions are off in the comment\'s circle', fix: 'Adopt a rule turning them on, by motion.' },
  }),
  rule<Reacting>({
    on: react,
    when: (s) => s.turned.exists(),
    refuse: { reason: 'a reaction is on or off', fix: 'Turn it on or off.' },
  }),
  rule({
    on: react,
    sqlOnly: 'several records: the actor\'s reactions to the comment',
    refuse: { reason: 'the reaction is not on or off as its payload names', fix: 'Turn it as the payload names.' },
  }),
]
