import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { Evolved } from '../../shared/models/evolve.ts'
import { known } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'
import { loading, refusing } from './bill.ts'

type Command = keyof typeof actions

// One record's save: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The bill is loaded as its saver reads it first, one they cannot read
// refused as one not there. Its `base`, the hash of the saved body the
// browser merged, goes in the payload with `replaced`, the hash of the
// body it replaces, read under the row's lock; the feat's guard refuses
// the save where they differ.
const saving = (input: BodySave, open: Open): Write<BodySaved, Evolved> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op: 'bill:body:save' satisfies Command,
    request: input,
    load: loading(input.bill, open),
    state: async (tx) => {
      const bills = open(tx)
      replaced = await bills.lock(input.bill)
      const saved = await bills.save(input.bill, input.snapshot)
      if (!saved) {
        throw refusing(known, { named: input.bill })
      }
      snapshot = saved.snapshot
      return { bill: input.bill, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves records' bodies, a call of saves, whole or not.
export async function saveBody(items: readonly BodySave[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<BodySaved>> {
  const op = 'bill:body:save'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, open)))
}
