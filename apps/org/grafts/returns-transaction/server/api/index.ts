// The graft's writes, reads and slice, which the shell mounts: a
// distribution distributed and posted in one write, which follows its
// approval, and the entry that posted it, on the distribution's page,
// with the Distribute button where the posting that followed was refused.
import { plural, type Slice } from '@cella/org-db'
import { distributeDistribution, distributed } from './writes.ts'
import { posted } from '../drivers/pg/posted.ts'
import { contract } from './contract.ts'

export { distributeDistribution, distributed } from './writes.ts'
export { posted } from '../drivers/pg/posted.ts'
export { against } from '../drivers/pg/replay.ts'
export type { Posted } from '../../shared/models/posted.ts'

export const slice: Slice = {
  name: 'returns-transaction',
  queries: contract,
  extends: {
    distributions: {
      item: async (db, id) => (await posted(db, [id]))[0],
      actions: {
        distribute: plural('returns:distribution:distribute', (form, id) => ({ distribution: id ?? '', motion: form.get('motion') }), distributeDistribution),
      },
    },
  },
  on: {
    'returns:distribution:approve': distributed,
  },
}
