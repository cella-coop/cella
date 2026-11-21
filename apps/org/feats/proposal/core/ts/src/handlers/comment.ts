import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import { thread } from '@cella/org-body/models'
import type { actions } from '../models/actions.ts'
import type { CommentDone, CommentPost, CommentPosted, CommentReact, CommentResolve } from '../models/comment.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Posts a comment on a proposal as the actor, under its write's receipt, in
// the proposal's circle, which the payload names for the power's guard: a
// root, or a reply to a root, which reopens it. Each `@[address]` its
// text gives is a mention, a row each in the order given, of a person the
// coop knows; `proposal.posts` refuses a reply to a reply, naming the root, a
// mention of no one, and a post naming otherwise than its rows. The text
// is its author's free text, and the log keeps it as written.
export async function postComment(input: CommentPost, deps: Deps): Out<'proposal:comment:post', CommentPosted> {
  const mentions = thread.mentioned(input.text)
  return write(deps, {
    op: 'proposal:comment:post' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ id: string; circle: string }>(
        `INSERT INTO proposal.comment (id, proposal, author, parent, text, posted)
         VALUES (cella.receipt(), $1, $2, $3, $4, cella.verdict_date())
         RETURNING id, circle`,
        [input.proposal, deps.actor, input.parent, input.text],
      )
      const comment = Number(rows[0].id)
      for (const [i, person] of mentions.entries()) {
        await tx.query(
          'INSERT INTO proposal.mention (comment, n, person) SELECT $1, $2, $3 WHERE EXISTS (SELECT FROM person.person WHERE address = $3)',
          [comment, i + 1, person],
        )
      }
      if (input.parent !== null) {
        await tx.query('UPDATE proposal.comment SET resolved = NULL WHERE id = $1 AND resolved IS NOT NULL', [input.parent])
      }
      return { proposal: input.proposal, comment, circle: rows[0].circle }
    },
    payload: (v) => ({ ...v, parent: input.parent, text: input.text, mentions }),
  })
}

// Resolves a proposal's root comment on the verdict date, or reopens it; the
// last write wins. `proposal.resolves` refuses a reply, naming its root.
export async function resolveComment(input: CommentResolve, deps: Deps): Out<'proposal:comment:resolve', CommentDone> {
  return write(deps, {
    op: 'proposal:comment:resolve' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ proposal: string; circle: string }>(
        `UPDATE proposal.comment SET resolved = CASE WHEN parent IS NULL AND $2 THEN cella.verdict_date() END
         WHERE id = $1 RETURNING proposal, circle`,
        [input.comment, input.resolved],
      )
      if (!rows[0]) {
        throw new Error(`no comment ${input.comment}`)
      }
      return { comment: input.comment, proposal: rows[0].proposal, circle: rows[0].circle }
    },
    payload: (v) => ({ ...v, resolved: input.resolved }),
  })
}

// Turns the actor's reaction to a proposal's comment on or off; the last write
// wins. `proposal.reacts` refuses an emoji not of core body's six, and any
// reaction where the comment's circle has `reactions` off, naming the
// circle and the rule that turned them off.
export async function reactToComment(input: CommentReact, deps: Deps): Out<'proposal:comment:react', CommentDone> {
  return write(deps, {
    op: 'proposal:comment:react' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ proposal: string; circle: string }>('SELECT proposal, circle FROM proposal.comment WHERE id = $1', [input.comment])
      if (!rows[0]) {
        throw new Error(`no comment ${input.comment}`)
      }
      if (input.on) {
        await tx.query('INSERT INTO proposal.reaction (comment, person, emoji) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
          input.comment,
          deps.actor,
          input.emoji,
        ])
      } else {
        await tx.query('DELETE FROM proposal.reaction WHERE comment = $1 AND person = $2 AND emoji = $3', [input.comment, deps.actor, input.emoji])
      }
      return { comment: input.comment, proposal: rows[0].proposal, circle: rows[0].circle }
    },
    payload: (v) => ({ ...v, emoji: input.emoji, on: input.on }),
  })
}
