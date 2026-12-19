import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySaveDistribution, BodySavedDistribution } from '../../shared/models/body-distribution.ts'
import type { Held, Open } from '../ports/index.ts'

type Command = keyof typeof actions

// One record's save: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The record is loaded as its saver reads it first, one they cannot read
// refused as one not there. Its `base`, the hash of the saved body the
// browser merged, goes in the payload with `replaced`, the hash of the
// body it replaces, read under the row's lock; the feat's guard refuses
// the save where they differ.
// It reaches the database only through the Returns port.
const saving = (input: BodySaveDistribution, open: Open): Write<BodySavedDistribution, Held> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op: 'returns:body:save-distribution' satisfies Command,
    request: input,
    load: async (db) => {
      const held = await open(db).loadBodied('distribution', input.distribution)
      if (!held) {
        throw refusal(`no distribution ${input.distribution}`)
      }
      return held
    },
    state: async (tx) => {
      const returns = open(tx)
      replaced = await returns.lock('distribution', input.distribution)
      const saved = await returns.save('distribution', input.distribution, input.snapshot)
      if (!saved) {
        throw refusal(`no distribution ${input.distribution}`)
      }
      snapshot = saved.snapshot
      return { distribution: input.distribution, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves records' bodies, a call of saves, whole or not.
export async function saveBodyDistribution(items: readonly BodySaveDistribution[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<BodySavedDistribution>> {
  const op = 'returns:body:save-distribution'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, open)))
}
