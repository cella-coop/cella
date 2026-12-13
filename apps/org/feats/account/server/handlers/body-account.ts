import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { BodySaveAccount, BodySavedAccount } from '../../shared/models/body-account.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions

// Saves a record's body: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// Its `base`, the hash of the saved body the browser merged, goes in the
// payload with `replaced`, the hash of the body it replaces, read under
// the row's lock; the feat's guard refuses the save where they differ.
export async function saveBodyAccount(input: BodySaveAccount, deps: Deps, open: Open): Promise<Outcome<(typeof actions)['account:body:save-account'], BodySavedAccount>> {
  let snapshot: unknown = null
  let replaced = ''
  return write(deps, {
    op: 'account:body:save-account' satisfies Action,
    request: input,
    state: async (tx) => {
      const books = open(tx)
      replaced = await books.lock('account', input.account)
      const saved = await books.save('account', input.account, input.snapshot)
      if (!saved) {
        throw new Error(`no record ${input.account}`)
      }
      snapshot = saved.snapshot
      return { account: input.account, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  })
}
