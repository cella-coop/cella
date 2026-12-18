// Core's graft joining the circles to the people: its writes, each
// agent's mandate granted, renewed and revoked and its device enrolled
// and revoked, served at POST /api/circle-person/<verb> on an agent's
// page, its forms grant, renew, recall, enrol and unenrol, since the
// page's own revoke is a device's, and each support mandate granted and
// ended by the motion it cites; its queries; who operates an agent, which
// the shells name in its writes; its replay equality, `against` and
// `supported`; and its slice, which the shell mounts.
import { plural, type Slice } from '@cella/org-db'
import { enrolDevice, grantMandate, renewMandate, revokeMandate, unenrolDevice } from './writes.ts'
import { contract } from './contract.ts'

export { endSupport, enrolDevice, grantMandate, grantSupport, renewMandate, revokeMandate, unenrolDevice } from './writes.ts'
export { operating } from '../drivers/pg/mandates.ts'
export { against, supported } from '../drivers/pg/replay.ts'

export const slice: Slice = {
  name: 'circle-person',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs): the support mandate's,
  // which membership-motion carries out and guards.
  public: ['circle-person:support:end', 'circle-person:support:grant'],
  queries: contract,
  extends: {
    people: {
      actions: {
        grant: plural('circle-person:mandate:grant', (form, id) => ({ agent: id ?? '', scope: form.get('scope') || null, term: form.get('term') || undefined }), grantMandate),
        renew: plural('circle-person:mandate:renew', (_, id) => ({ agent: id ?? '' }), renewMandate),
        recall: plural('circle-person:mandate:revoke', (_, id) => ({ agent: id ?? '' }), revokeMandate),
        enrol: plural('circle-person:device:enrol', (form, id) => ({ agent: id ?? '', key: form.get('key'), label: form.get('label') || undefined }), enrolDevice),
        unenrol: plural('circle-person:device:unenrol', (form, id) => ({ agent: id ?? '', key: form.get('key') }), unenrolDevice),
      },
    },
  },
}
