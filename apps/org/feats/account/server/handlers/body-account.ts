import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySaveAccount, BodySavedAccount } from '../../shared/models/body-account.ts'
import type { Open } from '../ports/index.ts'
import { there } from './books.ts'

const op = 'account:body:save-account' satisfies keyof typeof actions

// One record's save: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The record is loaded as its saver reads it first, one they cannot read
// refused as one not there. Its `base`, the hash of the saved body the
// browser merged, goes in the payload with `replaced`, the hash of the
// body it replaces, read under the row's lock; the feat's guard refuses
// the save where they differ.
const saving = (input: BodySaveAccount, open: Open): Write<BodySavedAccount> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op,
    request: input,
    load: there('account', input.account, open, () => refusal(`no record ${input.account}`)),
    state: async (tx) => {
      const books = open(tx)
      replaced = await books.lock('account', input.account)
      const saved = await books.save('account', input.account, input.snapshot)
      if (!saved) {
        throw refusal(`no record ${input.account}`)
      }
      snapshot = saved.snapshot
      return { account: input.account, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves records' bodies, a call of saves, whole or not.
export async function saveBodyAccount(items: readonly BodySaveAccount[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<BodySavedAccount>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, open)))
}
