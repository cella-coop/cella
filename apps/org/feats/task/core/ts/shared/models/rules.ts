import { rule } from '@cella/org-models'

// Task's rules, declared once as data (architecture.md, "Rules, enforced
// twice"). Its guards in `core/sql/007-comment.sql` and
// `core/sql/008-fields.sql` are the authority,
// run by the notary; its pg driver lists them and compiles each rule to
// the `WHEN` its guard refuses under, and its conformance test holds the
// two equal, and refusing and allowing alike. A guard judges a write as
// it leaves the comment, so a rule reads that, the payload and who wrote
// it.

// What `task.posts` judges: the comment the payload names, as the write
// leaves it, every field of it null where there is none, and what the
// payload names it.
export interface Posting {
  id: number | null
  // Its parent's parent, where its parent is a reply.
  above: number | null
  // The first person it mentions whom the coop does not know.
  unknown: string | null
  author: string | null
  task: string | null
  parent: number | null
  text: string | null
  // The people it mentions are a list its guard compares as `text[]`
  // with those the payload names, by a sqlOnly rule.
  namedTask: string | null
  namedParent: number | null
  namedText: string | null
  actor: string | null
}

// What `task.resolves` judges: the comment the payload names, every
// field of it null where there is none.
export interface Resolving {
  id: number | null
  parent: number | null
}

// What `task.reacts` judges: the comment the payload names, every field
// of it null where there is none, and the reaction the payload names.
export interface Reacting {
  id: number | null
  emoji: string | null
  // The `reactions` setting of the comment's circle.
  reactions: string | null
  // Whether the payload turns the reaction on, and whether the actor's
  // reaction is there as the write leaves it.
  turned: boolean | null
  reacted: boolean | null
}

// What `task.fills` judges: the task the payload names, null where there
// is none.
export interface Filling {
  task: string | null
}

const fill = 'task:task:fill'

const post = 'task:comment:post'
const resolve = 'task:comment:resolve'
const react = 'task:comment:react'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Posting>({
    on: post,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no such comment', fix: 'Name the comment the write posted.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.above.exists().not(),
    refuse: { reason: 'the comment replies to a reply', fix: 'Reply to its root.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.unknown.exists().not(),
    refuse: { reason: 'the comment mentions no one the coop knows', fix: 'Mention someone the picker offers.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.author.eq(s.actor),
    refuse: { reason: 'a comment is its author\'s own', fix: 'Post as yourself.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) =>
      s.task
        .eq(s.namedTask)
        .and(s.parent.eq(s.namedParent))
        .and(s.text.eq(s.namedText)),
    refuse: { reason: 'the comment was posted otherwise than its payload names', fix: 'Post it as the payload names it.' },
  }),
  // Its mentions, in order, are those the payload names, as `text[]`.
  rule({
    on: post,
    sqlOnly: 'compares text[], which the builder has no term for: one list has many texts as JSON',
    refuse: { reason: 'the comment was posted otherwise than its payload names', fix: 'Post it as the payload names it.' },
  }),
  rule<Resolving>({
    on: resolve,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no such comment', fix: 'Name a comment of the task.' },
  }),
  rule<Resolving>({
    on: resolve,
    when: (s) => s.parent.exists().not(),
    refuse: { reason: 'only a root is resolved', fix: 'Resolve its root.' },
  }),
  rule<Reacting>({
    on: react,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no such comment', fix: 'Name a comment of the task.' },
  }),
  rule<Reacting>({
    on: react,
    when: (s) => s.emoji.exists().and(s.emoji.in(['👍', '❤️', '😄', '🎉', '👀', '🙏'])),
    refuse: { reason: 'it is no reaction', fix: 'React with one of core body\'s six.' },
  }),
  rule<Reacting>({
    on: react,
    when: (s) => s.reactions.ne('off'),
    refuse: { reason: 'reactions are off in the comment\'s circle', fix: 'Adopt a rule turning them on, by motion.' },
  }),
  rule<Reacting>({
    on: react,
    when: (s) => s.turned.exists(),
    refuse: { reason: 'a reaction is on or off', fix: 'Turn it on or off.' },
  }),
  rule<Reacting>({
    on: react,
    when: (s) => s.turned.eq(s.reacted),
    refuse: { reason: 'the reaction is not as its payload names', fix: 'Turn it as the payload names.' },
  }),
  rule<Filling>({
    on: fill,
    when: (s) => s.task.exists(),
    refuse: { reason: 'no such task', fix: 'Name a task there is.' },
  }),
  rule({
    on: fill,
    sqlOnly: 'core field\'s check, field.unfit, its ELSE: the fill the write made is of a field defined on tasks in the task\'s circle, holding a value of its type',
    refuse: { reason: 'the field is not one of the task\'s, or its value not of its type', fix: 'Fill a field defined on tasks in its circle with a value of its type.' },
  }),
]
