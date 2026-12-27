import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { thread } from '@cella/org-body/models'
import { words } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import type { CommentDone, CommentPost, CommentPosted, CommentReact, CommentResolve } from '../../shared/models/comment.ts'
import { commented } from '../../shared/models/rules.ts'
import type { Of, OpenThreads } from '../ports/index.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// The project a post names, as its reader loads it: its owning circle.
const onProject = (project: string, open: OpenThreads) => async (db: Db): Promise<string> => {
  const circle = await open(db).project(project)
  if (!circle) {
    throw refusal(`no project ${project}`)
  }
  return circle
}

// The comment a resolve or a reaction names, as its reader loads it.
const ofComment = (comment: number, open: OpenThreads) => async (db: Db): Promise<Of> => {
  const of = await open(db).of(comment)
  if (!of) {
    const { reason, fix } = words(commented, { asked: comment })
    throw refusal(reason, fix)
  }
  return of
}

// Each handler reaches the database only through the Threads port, which
// `open` opens on the reader's connection for its load and on the write's
// transaction for the rest; the api hands it the pg driver. A command
// naming a project or a comment loads it as its reader first, one not
// there, or one they cannot read, refused in the same words, so a refusal
// never tells that it exists; what it writes it reads again inside the
// transaction. Each command takes a list of items and runs them as one
// call, each item alone, as its label declares (architecture/record-changes.md, "Plural
// calls").

// A call of `op`, one write for each item, the atomic its label declares
// or its caller asks where the label leaves it to them.
const calling = <I, T, L>(op: Command, items: readonly I[], deps: Deps, o: Asked, spec: (input: I) => Write<T, L>): Promise<Called<T>> =>
  call(deps, op, atomic(actions[op], o.atomic), items.map(spec))

// Posts a comment on a project as the actor, under its write's receipt, in
// the project's circle, which the payload names for the power's guard: a
// root, or a reply to a root, which reopens it. Each `@[address]` its
// text gives is a mention, a row each in the order given, of a person the
// coop knows; `project.posts` refuses a reply to a reply, naming the root, a
// mention of no one, and a post naming otherwise than its rows. The text
// is its author's free text, and the log keeps it as written.
const posting = (input: CommentPost, actor: string, open: OpenThreads): Write<CommentPosted, string> => {
  const mentions = thread.mentioned(input.text)
  return {
    op: 'project:comment:post' satisfies Command,
    request: input,
    load: onProject(input.project, open),
    state: async (tx) => {
      const { comment, circle } = await open(tx).post(input, actor, mentions)
      return { project: input.project, comment, circle }
    },
    payload: (v) => ({ ...v, parent: input.parent, text: input.text, mentions }),
  }
}

export async function postComment(items: readonly CommentPost[], deps: Deps, open: OpenThreads, o: Asked = {}): Promise<Called<CommentPosted>> {
  return calling('project:comment:post', items, deps, o, (i) => posting(i, deps.actor, open))
}

// Resolves a project's root comment on the verdict date, or reopens it; the
// last write wins. `project.resolves` refuses a reply, naming its root.
const resolving = (input: CommentResolve, open: OpenThreads): Write<CommentDone, Of> => ({
  op: 'project:comment:resolve' satisfies Command,
  request: input,
  load: ofComment(input.comment, open),
  state: async (tx) => {
    const of = await open(tx).resolve(input.comment, input.resolved)
    if (!of) {
      const { reason, fix } = words(commented, { asked: input.comment })
      throw refusal(reason, fix)
    }
    return { comment: input.comment, project: of.project, circle: of.circle }
  },
  payload: (v) => ({ ...v, resolved: input.resolved }),
})

export async function resolveComment(items: readonly CommentResolve[], deps: Deps, open: OpenThreads, o: Asked = {}): Promise<Called<CommentDone>> {
  return calling('project:comment:resolve', items, deps, o, (i) => resolving(i, open))
}

// Turns the actor's reaction to a project's comment on or off; the last write
// wins. `project.reacts` refuses an emoji not of core body's six, and any
// reaction where the comment's circle has `reactions` off, naming the
// circle and the rule that turned them off.
const reacting = (input: CommentReact, actor: string, open: OpenThreads): Write<CommentDone, Of> => ({
  op: 'project:comment:react' satisfies Command,
  request: input,
  load: ofComment(input.comment, open),
  state: async (tx) => {
    const threads = open(tx)
    const of = await threads.of(input.comment)
    if (!of) {
      const { reason, fix } = words(commented, { asked: input.comment })
      throw refusal(reason, fix)
    }
    await threads.react(input.comment, actor, input.emoji, input.on)
    return { comment: input.comment, project: of.project, circle: of.circle }
  },
  payload: (v) => ({ ...v, emoji: input.emoji, on: input.on }),
})

export async function reactComment(items: readonly CommentReact[], deps: Deps, open: OpenThreads, o: Asked = {}): Promise<Called<CommentDone>> {
  return calling('project:comment:react', items, deps, o, (i) => reacting(i, deps.actor, open))
}
