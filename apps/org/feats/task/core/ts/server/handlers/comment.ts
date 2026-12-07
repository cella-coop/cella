import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import { thread } from '@cella/org-body/models'
import type { actions } from '../../shared/models/actions.ts'
import type { Post, Posted, React, Reacted, Resolve, Resolved } from '../../shared/models/comment.ts'
import type { OpenThreads } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Each handler reaches the database only through the Threads port, which
// `open` opens on the write's transaction; the api hands it the pg driver.

// Posts a comment on a task as the actor, under its write's receipt, in
// the task's circle, which the payload names for the power's guard: a
// root, or a reply to a root, which reopens it. Each `@[address]` its
// text gives is a mention, a row each in the order given, of a person
// the coop knows; `task.posts` refuses a reply to a reply, naming the
// root, a mention of no one, and a post naming otherwise than its rows.
// The text is its author's free text, and the log keeps it as written.
export async function post(input: Post, deps: Deps, open: OpenThreads): Out<'task:comment:post', Posted> {
  const mentions = thread.mentioned(input.text)
  return write(deps, {
    op: 'task:comment:post' satisfies Action,
    request: input,
    state: async (tx) => {
      const { comment, circle } = await open(tx).post(input, deps.actor, mentions)
      return { task: input.task, comment, circle }
    },
    payload: (v) => ({ ...v, parent: input.parent, text: input.text, mentions }),
  })
}

// Resolves a task's root comment on the verdict date, or reopens it; the
// last write wins. `task.resolves` refuses a reply, naming its root.
export async function resolve(input: Resolve, deps: Deps, open: OpenThreads): Out<'task:comment:resolve', Resolved> {
  return write(deps, {
    op: 'task:comment:resolve' satisfies Action,
    request: input,
    state: async (tx) => {
      const of = await open(tx).resolve(input.comment, input.resolved)
      if (!of) {
        throw refusal(`no comment ${input.comment}`)
      }
      return { comment: input.comment, task: of.task, circle: of.circle }
    },
    payload: (v) => ({ ...v, resolved: input.resolved }),
  })
}

// Turns the actor's reaction to a task's comment on or off; the last
// write wins. `task.reacts` refuses an emoji not of core body's six, and
// any reaction where the comment's circle has `reactions` off, naming the
// circle and the rule that turned them off.
export async function react(input: React, deps: Deps, open: OpenThreads): Out<'task:comment:react', Reacted> {
  return write(deps, {
    op: 'task:comment:react' satisfies Action,
    request: input,
    state: async (tx) => {
      const threads = open(tx)
      const of = await threads.of(input.comment)
      if (!of) {
        throw refusal(`no comment ${input.comment}`)
      }
      await threads.react(input.comment, deps.actor, input.emoji, input.on)
      return { comment: input.comment, task: of.task, circle: of.circle }
    },
    payload: (v) => ({ ...v, emoji: input.emoji, on: input.on }),
  })
}
