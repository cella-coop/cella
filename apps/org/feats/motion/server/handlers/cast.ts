import { atomic, call, done, personal, single, type Called, type Deps, type Done, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Cast, Ranking } from '../../shared/models/motion.ts'
import { ownStance } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'
import { decided, evolved, happened, loading, moved, opened, reading } from './evolved.ts'
import { vote } from './vote.ts'

const op = 'motion:ballot:cast'

// A member's ranked ballot on a motion of two or more options, received
// now; their latest counts, as a stance does (index.md, "Ranked
// ballots"). On a secret motion its ranks are personal, so the log keeps
// their commitment and the vault the ranks. The motion loaded inside the
// write's transaction, as a stance's is, evolve casts the ballot by the
// write's receipt, refusing one on a motion of fewer than two options or
// ranking otherwise than every option and none of these each once, and
// `own_stance`'s rule judges it; the append writes it only where the
// motion is still open, its version. One off the roll is refused by
// `motion.casts` as the notary settles it.
export function casting(input: Ranking, open: Open): Write<Cast> {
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
      const e = happened(op, { motion: m.id, member: input.member, ranks: input.ranks, receipt }, by)
      const next = evolved(state, e).ballots.get(receipt)!
      if (!(await motions.cast(next, input.ranks))) {
        throw moved(m.id)
      }
      return { receipt }
    },
    payload: (cast) => ({
      ...input,
      ranks: secret ? personal('motion.ballot.ranks', input.member, input.ranks) : input.ranks,
      receipt: cast.receipt,
    }),
  }
}

// Casts ballots, a call of them, each standing alone.
export async function cast(items: readonly Ranking[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Cast>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => casting(i, open)))
}

// What follows a ballot: the stance it gives (`motion.ballot_stance`),
// For, or Consent under consent, where it ranks some option above none
// of these, Against, or Abstain or a veto party's Object under consent,
// where it ranks none there, given by `vote`, an effect citing the cast,
// so the procedure's quorum, share and vetoes count it as any stance. A
// call of several ballots reacts with each applied, a stance each.
export async function ranked(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const out: Done[] = []
  for (const { motion, member, ranks } of (Array.isArray(request) ? request : [request]) as Ranking[]) {
    const stance = await open(deps.db).stance(motion, member, ranks)
    out.push(done('motion:motion:vote', await single(vote, open)({ motion, member, stance }, deps)))
  }
  return out
}
