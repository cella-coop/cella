import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { empty } from '../../shared/models/evolve.ts'
import type { Propose, Proposed } from '../../shared/models/motion.ts'
import { balloted, proposes } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'
import { decided, evolved, happened, pending } from './evolved.ts'

const op = 'motion:motion:propose' satisfies keyof typeof actions

// Proposes a motion on the verdict date with the actions it decides,
// numbered the year's next (`m-2026-013`) under a lock on the numbering,
// so two proposals at once take two numbers, as its author: the role the
// proposal names, which `motion.authored` holds its proposer to holding
// that day, or else its circle. Its proposer is the person the write is
// for. Its procedure is the one the write gives it, which the graft
// knowing its requirements fixes, or consent; its method is its
// procedure's, and its ballot the one the proposal names or else the
// procedure's. The number and the procedure loaded, evolve makes the
// motion and its actions from none, `proposes`' and `balloted`'s rules
// judge it, and the append inserts it; its roll is fixed in the same
// write, those its procedure calls (`motion.fix`, which `motion.fixed`
// checks). The graft registering each action's kind checks the action,
// and the actor must sit in the circle (`motion.sits`). A graft that does
// more in the same write, as membership-motion fixes the procedure, runs
// this state inside its own. The title and the text are the proposer's
// words: the log commits to them and the vault keeps them. It reaches
// the database only through the Motions port, which `open` opens on the
// write's transaction.
export function proposing(input: Propose, open: Open): Write<Proposed> {
  const procedure = input.procedure ?? 'consent'
  let proposer = ''
  return {
    op,
    request: input,
    state: async (tx) => {
      const motions = open(tx)
      await motions.lock()
      const { motion, procedure: found, by } = await motions.number(procedure)
      if (!found) {
        throw new Error(`a motion is taken by a procedure of the coop’s, not “${procedure}”`)
      }
      proposer = by.actor
      const ballot = input.ballot ?? found.ballot
      const loaded = { ...empty(), procedures: new Map([[procedure, found.method]]) }
      const e = happened(
        op,
        { motion, circle: input.circle, author: input.author ?? null, procedure, ballot, deadline: input.deadline, title: pending, body: pending, actions: input.actions },
        by,
      )
      const next = evolved(loaded, e)
      const m = next.motions.get(motion)!
      if (!/^\d{4}-\d{2}-\d{2}$/.test(m.deadline)) {
        throw refusal(`${motion}'s deadline is written YYYY-MM-DD, not ${input.deadline}`)
      }
      const made = [...next.actions.values()]
      const today = day(by.today)
      decided(proposes, op, { which: m.id, id: m.id, proposed: day(m.proposed), closed: null, deadline: day(m.deadline), actions: made, named: input.actions.length, today })
      decided(balloted, op, { id: m.id, ballot: m.ballot, named: ballot })
      if (!(await motions.propose(m, { title: input.title, body: input.body }))) {
        throw refusal(`${motion} was taken since it was read`)
      }
      for (const a of made) {
        await motions.act(motion, a.n, a.kind, a.args)
      }
      await motions.fix(motion)
      return { motion, proposed: m.proposed, ballot: m.ballot as Proposed['ballot'], author: m.author }
    },
    payload: (v) => ({
      motion: v.motion,
      circle: input.circle,
      author: v.author,
      procedure,
      ballot: v.ballot,
      deadline: input.deadline,
      title: personal('motion.motion.title', proposer, input.title),
      body: personal('motion.motion.body', proposer, input.body),
      actions: input.actions,
    }),
  }
}

// Proposes motions, a call of them whole or not, each taking the next
// number.
export async function propose(items: readonly Propose[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Proposed>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => proposing(i, open)))
}
