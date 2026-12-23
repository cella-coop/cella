import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { Open } from '../ports/index.ts'
import { loading, type Loaded } from './decided.ts'

type Command = keyof typeof actions

// One record's save: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The invoice is loaded as its saver reads it first, one they cannot read
// refused as one not there. Its `base`, the hash of the saved body the
// browser merged, goes in the payload with `replaced`, the hash of the
// body it replaces, read under the row's lock; the feat's guard refuses
// the save where they differ.
const saving = (input: BodySave, open: Open): Write<BodySaved, Loaded> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op: 'invoice:body:save' satisfies Command,
    request: input,
    load: loading(input.invoice, open),
    state: async (tx) => {
      const invoices = open(tx)
      replaced = await invoices.lock(input.invoice)
      const saved = await invoices.save(input.invoice, input.snapshot)
      if (!saved) {
        throw refusal(`no invoice ${input.invoice}`)
      }
      snapshot = saved.snapshot
      return { invoice: input.invoice, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves records' bodies, a call of saves, whole or not.
export async function saveBody(items: readonly BodySave[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<BodySaved>> {
  const op = 'invoice:body:save'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, open)))
}
