import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { OpenEntries } from '../ports/index.ts'

type Action = keyof typeof actions

// Saves a record's body: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// Its `base`, the hash of the saved body the browser merged, goes in the
// payload with `replaced`, the hash of the body it replaces, read under
// the row's lock; the feat's guard refuses the save where they differ.
// It reaches the database only through the Entries port.
export async function saveBody(input: BodySave, deps: Deps, open: OpenEntries): Promise<Outcome<(typeof actions)['transaction:body:save'], BodySaved>> {
  let snapshot: unknown = null
  let replaced = ''
  return write(deps, {
    op: 'transaction:body:save' satisfies Action,
    request: input,
    state: async (tx) => {
      const entries = open(tx)
      replaced = await entries.lock(input.transaction)
      const saved = await entries.save(input.transaction, input.snapshot)
      if (!saved) {
        throw refusal(`no entry ${input.transaction}`)
      }
      snapshot = saved.snapshot
      return { transaction: input.transaction, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  })
}
