// The graft's read and its slice, which the shell mounts: a year's rate
// of interest and art. 14's ceiling beside it on a distribution's page.
// Its guard is SQL's alone.
import type { Slice } from '@cella/org-db'
import { ceilings } from '../drivers/pg/ceiling.ts'

export { ceilings } from '../drivers/pg/ceiling.ts'
export type { Ceiling } from '../../shared/models/ceiling.ts'

export const slice: Slice = {
  name: 'account-returns',
  extends: {
    distributions: { item: async (db, distribution) => (await ceilings(db, [distribution]))[0] },
  },
}
