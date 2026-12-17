// The graft's reads, its reaction and its slice, which the shell mounts:
// the motion approving a distribution, on the distribution's page, the
// motion that adopted the rule each terms copy, on the terms' page, and
// both on a motion's own; the drafted distributions a new motion may move
// to approve; and, once a motion adopts a work share rule, its values
// copied into terms by the returns feat's write that follows the
// adoption. Approving and adopting cite the motion; both are the
// returns feat's writes.
import type { Slice } from '@cella/org-db'
import { approvals, drafts } from '../drivers/pg/approval.ts'
import { adoptions } from '../drivers/pg/adoption.ts'
import { adopted } from './writes.ts'

export { approvals, drafts } from '../drivers/pg/approval.ts'
export { adoptions } from '../drivers/pg/adoption.ts'
export { adopted } from './writes.ts'
export { against } from '../drivers/pg/replay.ts'
export type { Approval } from '../../shared/models/approval.ts'
export type { Adoption } from '../../shared/models/adoption.ts'

export const slice: Slice = {
  name: 'motion-returns',
  extends: {
    distributions: { item: async (db, distribution) => (await approvals(db, 'distribution', [distribution]))[0] },
    bases: { item: async (db, terms) => (await adoptions(db, 'terms', [terms]))[0] },
    motions: {
      about: async (db) => ({ distributions: await drafts(db) }),
      item: async (db, motion) => ({ approvals: (await approvals(db, 'motion', [motion]))[0], adoptions: (await adoptions(db, 'motion', [motion]))[0] }),
    },
  },
  on: {
    'motion:policy:adopt': adopted,
  },
}
