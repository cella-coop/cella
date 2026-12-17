// The graft's writes, reads and slice, which the shell mounts: what a
// worker's part of the work share became, on their statement; a member's
// own statements, on their page; and a year's return to the federation,
// on the distribution's page. What follows a distribution, each
// associate's part employed in shares, is this graft's reaction, a write
// of its own for each.
import type { Slice } from '@cella/org-db'
import { employed, figures, owed } from '../drivers/pg/returns.ts'
import { credited } from './writes.ts'
import { contract } from './contract.ts'

export { employed, figures, owed } from '../drivers/pg/returns.ts'
export { credited, employing, employPart } from './writes.ts'
export { against } from '../drivers/pg/replay.ts'
export type { Credited, Employ, Employed, Figure, Movement, Owed } from '../../shared/models/returns.ts'

export const slice: Slice = {
  name: 'account-membership-returns-transaction',
  queries: contract,
  extends: {
    statements: { item: async (db, id) => (await employed(db, [id]))[0] },
    distributions: { item: async (db, id) => (await figures(db, [id]))[0] },
    people: { item: async (db, id, actor) => (await owed(db, [id], actor))[0] },
  },
  on: {
    'returns:distribution:distribute': credited,
  },
}
