import type { Outcome } from '@cella/org-actions'
import { personal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Post, Posted } from '../../shared/models/thread.ts'
import type { Open } from '../ports/index.ts'

const op = 'motion:message:post' satisfies keyof typeof actions

// A message on a motion's deliberation, received now, as the acting
// member, perhaps answering another. A closed motion takes none, by the
// feat's trigger; the table generates the handles it mentions and the
// documents it links from its text, and those are what it submits; it
// signs the fields it reads, so a request naming its own reads as none;
// `motion.posts` checks it is the actor's own and names what its payload
// does, and the grafts that each mention is a member and each link a
// document, and that the actor sits in the motion's circle. The text is
// the author's words: the log commits to it and the vault keeps it. It
// reaches the database only through the Motions port, which `open` opens
// on the write's transaction.
export async function post(input: Post, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Posted>> {
  return write(deps, {
    op,
    request: { motion: input.motion, member: input.member, reply: input.reply, body: input.body },
    state: async (tx) => {
      const posted = await open(tx).post(input.motion, input.member, input.reply, input.body)
      return { message: Number(posted.message), mentions: posted.mentions, links: posted.links }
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
  })
}
