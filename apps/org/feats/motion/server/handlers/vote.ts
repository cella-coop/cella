import { atomic, call, personal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Cast, Vote } from '../../shared/models/motion.ts'
import { ownStance, seals } from '../../shared/models/rules.ts'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'
import { decided, evolved, happened, loading, moved, opened, pending, reading } from './evolved.ts'

const op = 'motion:motion:vote'

// A member's stance, received now; their stance with the highest receipt
// counts. On a secret ballot the stance is personal, so the log keeps its commitment
// and the vault the stance. The motion loaded inside the write's transaction, since a founder
// votes on the motions of an org whose seats cover no read yet
// (architecture/code.md, "Handlers"), evolve gives the stance by
// the write's receipt, `own_stance`'s and `seals`' rules judge it, and the
// append writes it only where the motion is still open, its version. A
// stance on no motion, on a closed one or for another member is refused
// before it is written, and one off the roll by the membership-motion
// graft's guard, each as Refused. It reaches the database only through
// the Motions port, which `open` opens on the write's transaction.
export function voting(input: Vote, open: Open): Write<Cast> {
  let secret = false
  return {
    op,
    request: input,
    state: async (tx) => {
      const s = await loading(input.motion, open)(tx)
      const motions = open(tx)
      const { state, receipt, by } = await reading(motions, s)
      const m = opened(state, input.motion)
      secret = m.ballot === 'secret'
      decided(ownStance, op, { member: input.member, actor: by.actor })
      const e = happened(op, { motion: m.id, member: input.member, stance: secret ? pending : input.stance, receipt }, by)
      const next = evolved(state, e).votes.get(receipt)!
      decided(seals, op, { secret, committed: next.stance.commitment !== null })
      if (!(await motions.vote(next, input.stance))) {
        throw moved(m.id)
      }
      return { receipt }
    },
    payload: (cast) => ({
      ...input,
      stance: secret ? personal('motion.vote.stance', input.member, input.stance) : input.stance,
      receipt: cast.receipt,
    }),
  }
}

// Gives stances, a call of them, each standing alone.
export async function vote(items: readonly Vote[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Cast>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => voting(i, open)))
}
