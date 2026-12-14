import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { BodySaveDistribution, BodySavedDistribution } from '../../shared/models/body-distribution.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions

// Saves a record's body: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// Its `base`, the hash of the saved body the browser merged, goes in the
// payload with `replaced`, the hash of the body it replaces, read under
// the row's lock; the feat's guard refuses the save where they differ.
// It reaches the database only through the Returns port.
export async function saveBodyDistribution(input: BodySaveDistribution, deps: Deps, open: Open): Promise<Outcome<(typeof actions)['returns:body:save-distribution'], BodySavedDistribution>> {
  let snapshot: unknown = null
  let replaced = ''
  return write(deps, {
    op: 'returns:body:save-distribution' satisfies Action,
    request: input,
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
  })
}
