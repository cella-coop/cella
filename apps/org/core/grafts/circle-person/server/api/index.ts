// Core's graft joining the circles to the people: its writes, an agent
// brought in, served at POST /api/circle-person/add from the people
// collection's New form, each agent's mandate granted, renewed and
// revoked and its device enrolled and revoked, served at POST
// /api/circle-person/<verb> on an agent's
// page, its forms grant, renew, recall, enrol and unenrol, since the
// page's own revoke is a device's, and each support mandate granted and
// ended by the motion it cites; its queries; who operates an agent, which
// the shells name in its writes; its replay equality, `against`,
// `supported` and `operated`; and its slice, which the shell mounts.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { addAgent, enrolDevice, grantMandate, renewMandate, revokeMandate, unenrolDevice } from './writes.ts'
import { contract } from './contract.ts'
import { offered } from '../drivers/pg/circles.ts'

export { addAgent, endSupport, enrolDevice, grantMandate, grantSupport, renewMandate, revokeMandate, unenrolDevice } from './writes.ts'
export { operating } from '../drivers/pg/mandates.ts'
export { against, operated, supported } from '../drivers/pg/replay.ts'

// What each form reads: the people collection's New form that brings an
// agent in its address and name, required, its operator, a person's
// address, `role:<id>` or `circle:<id>`, none for whoever brings it in,
// and its owning circle, none for the assembly; on an agent's page, a
// grant its scope, a circle's id or none for the whole coop's, and its
// term in whole days; a device's enrolment its key, the algorithm it is in,
// `ed25519` or `p256`, and its label, and its
// unenrolment its key; a renewal and a recall none, their record the
// agent.
const added = { address: { kind: 'text', required: true }, name: { kind: 'text', required: true }, operated: { kind: 'text' }, circle: { kind: 'text' } } as const satisfies FormFields
const granted = { scope: { kind: 'text' }, term: { kind: 'number' } } as const satisfies FormFields
const enrolled = { key: { kind: 'text', required: true }, alg: { kind: 'text', required: true, values: ['ed25519', 'p256'] }, label: { kind: 'text' } } as const satisfies FormFields
const unenrolled = { key: { kind: 'text', required: true } } as const satisfies FormFields
const recorded = {} as const satisfies FormFields

export const slice: Slice = {
  name: 'circle-person',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs): the support mandate's,
  // which membership-motion carries out and guards.
  public: ['circle-person:support:end', 'circle-person:support:grant'],
  queries: contract,
  extends: {
    people: {
      about: offered,
      actions: {
        add: plural('circle-person:agent:add', (form) => ({ agent: form.get('address'), name: form.get('name'), operated: form.get('operated') || null, circle: form.get('circle') || null }), addAgent, added),
        grant: plural('circle-person:mandate:grant', (form, id) => ({ agent: id ?? '', scope: form.get('scope') || null, term: form.get('term') || undefined }), grantMandate, granted),
        renew: plural('circle-person:mandate:renew', (_, id) => ({ agent: id ?? '' }), renewMandate, recorded),
        recall: plural('circle-person:mandate:revoke', (_, id) => ({ agent: id ?? '' }), revokeMandate, recorded),
        enrol: plural('circle-person:device:enrol', (form, id) => ({ agent: id ?? '', key: form.get('key'), alg: form.get('alg') as 'ed25519' | 'p256', label: form.get('label') || undefined }), enrolDevice, enrolled),
        unenrol: plural('circle-person:device:unenrol', (form, id) => ({ agent: id ?? '', key: form.get('key') }), unenrolDevice, unenrolled),
      },
    },
  },
}
