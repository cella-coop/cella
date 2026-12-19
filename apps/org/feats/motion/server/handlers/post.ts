import { atomic, call, personal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import { posts } from '../../shared/models/rules.ts'
import type { Post, Posted } from '../../shared/models/thread.ts'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'
import { decided, evolved, happened, loading, moved, opened, pending, reading } from './evolved.ts'

const op = 'motion:message:post' satisfies keyof typeof actions

// A message on a motion's deliberation, received now, as the acting
// member, perhaps answering another. The motion and the message it
// answers loaded as its poster reads them, before the write's
// transaction, evolve posts it by the write's receipt, holding a reply
// to an earlier message of the same motion, `posts`' rules judge it, and
// the append writes it only where the motion is still open, its version:
// a message on no motion, on a closed one or as another member is refused
// before it is written. The table generates the handles it mentions and
// the documents it links from its text, and those are what it submits;
// it signs the fields it reads, so a request naming its own reads as
// none; `motion.posts` checks again it is the actor's own and names what
// its payload does, and the grafts that each mention is a member and each
// link a document, and that the actor sits in the motion's circle. The
// text is the author's words: the log commits to it and the vault keeps
// it. It reaches the database only through the Motions port, which
// `open` opens on the reader's connection for its load and on the
// write's transaction for the rest.
export function posting(input: Post, open: Open): Write<Posted, Evolved> {
  return {
    op,
    request: { motion: input.motion, member: input.member, reply: input.reply, body: input.body },
    load: loading(input.motion, open, input.reply),
    state: async (tx, _, s) => {
      const motions = open(tx)
      const { state, receipt, by } = await reading(motions, s)
      const m = opened(state, input.motion)
      decided(posts, op, {
        numbered: String(receipt), message: receipt, member: input.member, motion: m.id, reply: input.reply, named: input.motion, replying: input.reply, actor: by.actor,
      })
      const e = happened(op, { motion: m.id, member: input.member, message: receipt, reply: input.reply, body: pending }, by)
      const next = evolved(state, e).messages.get(receipt)!
      const posted = await motions.post(next, input.body)
      if (!posted) {
        throw moved(m.id)
      }
      return { message: receipt, mentions: posted.mentions, links: posted.links }
    },
    payload: (v) => ({
      motion: input.motion,
      member: input.member,
      message: v.message,
      reply: input.reply,
      body: personal('motion.message.body', input.member, input.body),
      mentions: v.mentions,
      links: v.links,
    }),
  }
}

// Posts messages, a call of them whole or not.
export async function post(items: readonly Post[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Posted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => posting(i, open)))
}
