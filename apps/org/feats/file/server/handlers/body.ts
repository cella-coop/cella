import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { Held, Open } from '../ports/index.ts'

const op = 'file:body:save' satisfies keyof typeof actions

// One record's save: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The file is loaded as its saver reads it first, one they cannot read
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
      const file = await open(db).load(input.file)
      if (!file) {
        throw refusal(`no file ${input.file}`)
      }
      return file
    },
    state: async (tx) => {
      const files = open(tx)
      replaced = await files.lock(input.file)
      const saved = await files.save(input.file, input.snapshot)
      if (!saved) {
        throw refusal(`no file ${input.file}`)
      }
      snapshot = saved.snapshot
      return { file: input.file, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves records' bodies, a call of saves, whole or not.
export async function saveBody(items: readonly BodySave[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<BodySaved>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, open)))
}
