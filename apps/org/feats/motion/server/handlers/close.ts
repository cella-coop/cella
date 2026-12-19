import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import type { Close, Closed } from '../../shared/models/motion.ts'
import { closes, openUntil } from '../../shared/models/rules.ts'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'
import { decided, evolved, happened, loading, moved, opened, reading, refusing } from './evolved.ts'

const op = 'motion:motion:close'

// The close as a write a graft may extend in its transaction, as
// membership-motion does with the admissions a passing close makes. The
// motion loaded inside the write's transaction, as a vote's is, evolve closes it on the verdict date at the close's own
// receipt, its cutoff, which fixes the stances that made it, those
// received before it; `closes`' rules judge it, and the append writes it
// only where the motion is still open, its version. A close of no motion,
// of a closed one or before its deadline is refused before it is written.
// It then counts its roll, the people of it whose seat counts that day
// (`motion.count`, which `motion.counted_roll` checks). Whether the closer
// sits in its circle is the guard's, `motion.sits`. It reaches the
// database only through the Motions port, which `open` opens on the
// write's transaction.
export function closing(input: Close, open: Open): Write<Closed> {
  return {
    op,
    request: input,
    state: async (tx) => {
      const s = await loading(input.motion, open)(tx)
      const motions = open(tx)
      const { state, receipt, by } = await reading(motions, s)
      const loaded = state.motions.get(input.motion)
      if (loaded?.closed) {
        throw refusal(`${loaded.id} closed on ${loaded.closed}`)
      }
      const m = opened(state, input.motion)
      if (by.today < m.deadline) {
        throw refusing(openUntil, { id: m.id, deadline: m.deadline })
      }
      const next = evolved(state, happened(op, { motion: m.id, cutoff: receipt }, by)).motions.get(m.id)!
      decided(closes, op, { which: m.id, id: next.id, closed: day(next.closed!), deadline: day(next.deadline), today: day(by.today) })
      if (!(await motions.close(next))) {
        throw moved(m.id)
      }
      await motions.count(m.id)
      return { motion: m.id, closed: next.closed!, cutoff: receipt }
    },
    payload: (v) => ({ ...input, closed: v.closed, cutoff: v.cutoff }),
  }
}

// Closes motions, a call of closes, each standing alone.
export async function close(items: readonly Close[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Closed>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => closing(i, open)))
}
