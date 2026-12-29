import { rule } from '@cella/org-models'

// Task's rules, declared once as data (architecture/record-changes.md, "Rules, enforced
// twice"). Its guards in `server/drivers/pg/007-comment.sql` are the authority,
// run by the notary; its pg driver lists them and compiles each rule to
// the `WHEN` its guard refuses under, and its conformance test holds the
// two equal, and refusing and allowing alike. A guard judges a write as
// it leaves the comment, so a rule reads that, the payload and who wrote
// it. Each rule refuses in the words its guard says, its reason and its
// fix, a `{field}` in them the value read (architecture/record-changes.md, "Conformance").

// What `task.posts` judges: the comment the payload names, as the write
// leaves it, every field of it null where there is none, and what the
// payload names it.
export interface Posting {
  // The comment the payload names, by its id as named.
  named: string | null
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
  named: string | null
  id: number | null
  parent: number | null
}

// What `task.reacts` judges: the comment the payload names, every field
// of it null where there is none, and the reaction the payload names.
export interface Reacting {
  named: string | null
  id: number | null
  emoji: string | null
  // The comment's circle, its `reactions` setting, and the rule that
  // set it, null where none did.
  circle: string | null
  reactions: string | null
  policy: string | null
  // Whether the payload turns the reaction on, and whether the actor's
  // reaction is there as the write leaves it.
  turned: boolean | null
  reacted: boolean | null
}

const post = 'task:comment:post'
const resolve = 'task:comment:resolve'
const react = 'task:comment:react'

// The comment the payload names is there: its handlers refuse a resolve
// or a reaction of one that is not in these words before its payload is
// built.
export const resolvable = rule<Resolving>({
  on: resolve,
  when: (s) => s.id.exists(),
  refuse: { reason: 'no comment {named}', fix: 'Name a comment of the task.' },
})

export const reactable = rule<Reacting>({
  on: react,
  when: (s) => s.id.exists(),
  refuse: { reason: 'no comment {named}', fix: 'Name a comment of the task.' },
})

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Posting>({
    on: post,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no comment {named}', fix: 'Name the comment the write posted.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.above.exists().not(),
    refuse: { reason: 'comment {parent} is a reply', fix: 'Reply to its root, comment {above}.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.unknown.exists().not(),
    refuse: { reason: 'a mention names no one the coop knows', fix: 'Mention someone the picker offers.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) => s.author.eq(s.actor),
    refuse: { reason: 'the actor may not post as another person, and a comment is its author\'s own', fix: 'Post as yourself.' },
  }),
  rule<Posting>({
    on: post,
    when: (s) =>
      s.task
        .eq(s.namedTask)
        .and(s.parent.eq(s.namedParent))
        .and(s.text.eq(s.namedText)),
    refuse: { reason: 'comment {id} was posted otherwise than its payload names', fix: 'Post it as the payload names it.' },
  }),
  // Its mentions, in order, are those the payload names, as `text[]`.
  rule({
    on: post,
    sqlOnly: 'compares text[], which the builder has no term for: one list has many texts as JSON',
    refuse: { reason: 'comment {id} was posted otherwise than its payload names', fix: 'Post it as the payload names it.' },
  }),
  resolvable,
  rule<Resolving>({
    on: resolve,
    when: (s) => s.parent.exists().not(),
    refuse: { reason: 'comment {id} is a reply', fix: 'Resolve its root, comment {parent}.' },
  }),
  reactable,
  rule<Reacting>({
    on: react,
    when: (s) => s.emoji.exists().and(s.emoji.in(['👍', '❤️', '😄', '🎉', '👀', '🙏'])),
    refuse: { reason: '{emoji} is no reaction', fix: 'React with one of 👍 ❤️ 😄 🎉 👀 🙏.' },
  }),
  rule<Reacting>({
    on: react,
    when: (s) => s.reactions.ne('off'),
    refuse: { reason: 'reactions are off in {circle}, by rule {policy}', fix: 'Adopt a rule turning them on, by motion.' },
  }),
  rule<Reacting>({
    on: react,
    when: (s) => s.turned.exists(),
    refuse: { reason: 'a reaction is on or off', fix: 'Turn it on or off.' },
  }),
  rule<Reacting>({
    on: react,
    when: (s) => s.turned.eq(s.reacted),
    refuse: { reason: 'the reaction to comment {id} is not as its payload names', fix: 'Turn it as the payload names.' },
  }),
]
