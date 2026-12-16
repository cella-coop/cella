import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { Founded, Founding } from '../../shared/models/founding.ts'
import type { Open } from '../ports/index.ts'

const op = 'membership-motion:scope:found' satisfies keyof typeof actions

// A coop's founding, as the log's first entry, signed by a founder
// seated in its root: `membership_motion.founds` lets it settle only on
// an empty log, as a form cella offers whose defaults its policies take,
// once its root can decide, by a founding motion of the root its
// founders, each seated there with a vote, decided. The log keeps the
// form, the motion, where it came from, how many rows of each kind, and
// the rows themselves as `cella.carry` reads them once they are in, each
// personal value as its commitment, so the fold applies them to an empty
// database before any other entry; and, as `refs`, the Refs of the
// records it carries in, read from those rows (`cella.carried_refs`), so
// core's reference index holds them from the founding on.
export const founding = (input: Founding, open: Open): Write<Founded> => ({
  op,
  request: { form: input.form, motion: input.motion, from: input.from },
  state: async (tx) => {
    const founded = await input.load(tx)
    const { carried, refs } = await open(tx).carried()
    return { form: input.form, motion: input.motion, from: input.from, founded, carried, refs }
  },
  payload: (v) => ({ ...v }),
})

// Founds a coop, all or nothing, as its label declares. A coop is founded
// once, so a call holds one founding: a call of several founds none, each
// refused by its place before anything is signed.
export async function found(items: readonly Founding[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Founded>> {
  if (items.length > 1) {
    const reason = `a coop is founded once: a call of ${items.length} foundings founds none`
    return { applied: [], refused: items.map((_, item) => ({ item, reason, fix: 'Call with one founding.' })), entry: null }
  }
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => founding(i, open)))
}
