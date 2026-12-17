// The graft's reads and its slice, which the shell mounts. It writes
// nothing: the proposal it fills in is membership-motion's, put to
// the assembly from a member's page.
import type { Slice } from '@cella/org-db'
import { admission } from '../drivers/pg/admission.ts'

export { admission } from '../drivers/pg/admission.ts'

// On the page of someone invited after a probation, where their admission
// stands.
export const slice: Slice = {
  name: 'employment-membership-motion',
  extends: {
    people: { item: async (db, member) => (await admission(db, [member]))[0] },
  },
}
