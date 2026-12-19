import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { Held, Open } from '../ports/index.ts'

const op = 'import:body:save' satisfies keyof typeof actions

// One record's save: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The run is loaded as its saver reads it first, one they cannot read
// refused as one not there. Its `base`, the hash of the saved body the
// browser merged, goes in the payload with `replaced`, the hash of the
// body it replaces, read under the row's lock; the feat's guard refuses
// the save where they differ.
const saving = (input: BodySave, open: Open): Write<BodySaved, Held> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op,
    request: input,
    load: async (db) => {
      const run = await open(db).load(input.import)
      if (!run) {
        throw refusal(`no run ${input.import}`)
      }
      return run
    },
    state: async (tx) => {
      const runs = open(tx)
      replaced = await runs.lock(input.import)
      const saved = await runs.save(input.import, input.snapshot)
      if (!saved) {
        throw refusal(`no run ${input.import}`)
      }
      snapshot = saved.snapshot
      return { import: input.import, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves records' bodies, a call of saves, whole or not.
export async function saveBody(items: readonly BodySave[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<BodySaved>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, open)))
}
