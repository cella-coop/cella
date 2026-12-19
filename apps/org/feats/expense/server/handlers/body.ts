import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { Evolved } from '../../shared/models/expense.ts'
import type { Open } from '../ports/index.ts'
import { loading } from './expense.ts'

type Command = keyof typeof actions

// One record's save: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The expense is loaded as its saver reads it first, one they cannot
// read refused as one not there. Its `base`, the hash of the saved body
// the browser merged, goes in the payload with `replaced`, the hash of
// the body it replaces, read under the row's lock; the feat's guard
// refuses the save where they differ.
const saving = (input: BodySave, open: Open): Write<BodySaved, Evolved> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op: 'expense:body:save' satisfies Command,
    request: input,
    load: loading(input.expense, open),
    state: async (tx) => {
      const expenses = open(tx)
      replaced = await expenses.lock(input.expense)
      const saved = await expenses.save(input.expense, input.snapshot)
      if (!saved) {
        throw refusal(`no expense ${input.expense}`)
      }
      snapshot = saved.snapshot
      return { expense: input.expense, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves records' bodies, a call of saves, whole or not.
export async function saveBody(items: readonly BodySave[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<BodySaved>> {
  const op = 'expense:body:save'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, open)))
}
