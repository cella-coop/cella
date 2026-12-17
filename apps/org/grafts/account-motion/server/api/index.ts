// The graft's reads, its reaction and its slice, which the shell mounts:
// the motion that adopted the rule each capital terms copy, on the terms'
// page, and the terms a motion's rules made, on its own; and, once a
// motion adopts a capital rule, its values copied into terms by the
// account feat's write that follows the adoption.
import type { Slice } from '@cella/org-db'
import { adoptions } from '../drivers/pg/adoption.ts'
import { adopted } from './writes.ts'

export { adoptions } from '../drivers/pg/adoption.ts'
export { adopted } from './writes.ts'
export type { Adoption } from '../../shared/models/adoption.ts'

export const slice: Slice = {
  name: 'account-motion',
  extends: {
    terms: { item: async (db, terms) => (await adoptions(db, 'terms', [terms]))[0] },
    motions: { item: async (db, motion) => (await adoptions(db, 'motion', [motion]))[0] },
  },
  on: {
    'motion:policy:adopt': adopted,
  },
}
