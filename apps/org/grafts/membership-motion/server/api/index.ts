// The graft's reads and its slice, which the shell mounts: what a motion
// asks of members, on the motion's page and the member's, and the
// members its discussion names, and the mentions waiting on a member;
// and the template a founding starts from, and the founding's terms from
// the template its founders kept, which the founding page reads.
import type { Slice } from '@cella/org-db'
import { asked, people } from '../drivers/pg/admission.ts'
import { mentions } from '../drivers/pg/inbox.ts'
import { founds } from './templated.ts'

export { asked, people } from '../drivers/pg/admission.ts'
export { mentions } from '../drivers/pg/inbox.ts'
export { against } from '../drivers/pg/replay.ts'
export { chosen, founds, template } from './templated.ts'
export type { Asked, Kind, OnMotion, People } from '../../shared/models/admission.ts'
export type { Chosen } from '../../shared/models/templated.ts'

export const slice: Slice = {
  name: 'membership-motion',
  // How the founding page founds an org.
  founds,
  extends: {
    motions: { item: async (db, motion) => ({ asked: (await asked(db, 'motion', [motion]))[0], people: (await people(db, [motion]))[0] }) },
    people: { item: async (db, member) => (await asked(db, 'member', [member]))[0] },
    // The mentions waiting on the acting member, in their inbox.
    inbox: { rows: mentions },
  },
}
export * as circles from './circles.ts'
export { apply, appointing, carried, close, foundScope, propose, put, roll, stances, standing, turnout } from './circles.ts'
export type { Admitted, Applied, Founded, Founding } from './circles.ts'
