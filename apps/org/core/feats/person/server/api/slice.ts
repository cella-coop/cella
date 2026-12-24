import { plural, type Form, type FormFields, type Slice } from '@cella/org-db'
import { disclose, enrolDevice, forget, profile, revokeDevice } from './writes.ts'
import { devices, listing as listed } from '../drivers/pg/device.ts'
import { account, listing, people, person } from '../drivers/pg/person.ts'
import type { Alg } from '../../shared/models/device.ts'
import type { Profile } from '../../shared/models/person.ts'
import { contract } from './contract.ts'

// What each form reads: a person's page renames them, their Account
// settings save the name, email and phone they changed, a disclosure
// whether the person's own figures follow open books' disclosure rule,
// `yes` or `no`, a device's enrolment its key, the algorithm it is in,
// `ed25519` or `p256`, and its label, and its revocation its key, and a
// forgetting reads none, its record the person.
const named = { name: { kind: 'text' } } as const satisfies FormFields
const profiled = { name: { kind: 'text' }, email: { kind: 'text' }, phone: { kind: 'text' } } as const satisfies FormFields
const enrolled = { key: { kind: 'text', required: true }, alg: { kind: 'text', required: true, values: ['ed25519', 'p256'] }, label: { kind: 'text' } } as const satisfies FormFields
const keyed = { key: { kind: 'text', required: true } } as const satisfies FormFields
const disclosed = { discloses: { kind: 'text', required: true, values: ['yes', 'no'] } } as const satisfies FormFields
const recorded = {} as const satisfies FormFields

// Core's people as the shell mounts them: the people collection, read
// from its schema, each person's devices on their page, and the profile
// writes there. Every feat builds on core, so any slice may extend its
// collections. Who comes in, by an invitation or a hire, is membership's
// and employment's. The inbox, what waits on the acting person, is filled by
// the slices that know each kind of ask; this feat keeps none of its own.
// Every device, listed. A person revokes one of their devices from
// another, on their own page and in their Account settings; they enrol a
// later device, a key another browser made, in their Account settings.
export const slice: Slice = {
  name: 'person',
  queries: contract,
  core: true,
  // Its public op, which the founding runs as its part, and whose request
  // only expands (tools/public.mjs).
  public: ['person:person:found'],
  collections: {
    people: {
      list: listing,
      item: async (db, address) => {
        const found = await person(db, address)
        return found && { ...found, devices: await devices(db, address) }
      },
      index: async (db) => (await people(db)).map((p) => ({ id: p.id, title: p.name, sub: p.address })),
      actions: {
        profile: plural('person:person:profile', (form, id) => ({ person: id ?? '', name: form.get('name') || undefined }), profile, named),
        disclose: plural('person:person:disclose', (form, id, deps) => ({ person: id ?? deps.actor, discloses: form.get('discloses') === 'yes' }), disclose, disclosed),
        forget: plural('person:person:forget', (_, id) => ({ person: id ?? '' }), forget, recorded),
        revoke: plural('person:device:revoke', (form) => ({ key: form.get('key') }), revokeDevice, keyed),
      },
    },
    inbox: {},
    devices: { list: listed },
  },
  // The acting person's own Account settings: their name and contact
  // details, saved by `profile` as their own, whether their own figures
  // follow open books' disclosure rule, saved by `disclose`, and their
  // devices, each other current one revoked from this one. A disclosure
  // on the people collection, for the cli, names the person its record
  // names, or the actor where it names none.
  settings: {
    account: {
      read: async (db, actor) => {
        const found = await account(db, actor)
        return found && { ...found, devices: await devices(db, actor) }
      },
      actions: {
        profile: plural('person:person:profile', (form, _, deps) => ({ person: deps.actor, ...given(form) }), profile, profiled),
        disclose: plural('person:person:disclose', (form, _, deps) => ({ person: deps.actor, discloses: form.get('discloses') === 'yes' }), disclose, disclosed),
        enrol: plural('person:device:enrol', (form, _, deps) => ({ address: deps.actor, key: form.get('key').trim(), alg: form.get('alg').trim() as Alg, label: form.get('label').trim() || 'new browser' }), enrolDevice, enrolled),
        revoke: plural('person:device:revoke', (form) => ({ key: form.get('key') }), revokeDevice, keyed),
      },
    },
  },
}

// The profile fields a settings form posts, those it changed alone: a
// name is never empty, and an email or phone left empty is cleared.
function given(form: Form): Omit<Profile, 'person'> {
  const sent = (name: string) => form.all(name).length > 0
  if (sent('name') && !form.get('name').trim()) {
    throw new Error('a name cannot be empty: type the name you go by')
  }
  return {
    ...(sent('name') ? { name: form.get('name').trim() } : {}),
    ...(sent('email') ? { email: form.get('email').trim() || null } : {}),
    ...(sent('phone') ? { phone: form.get('phone').trim() || null } : {}),
  }
}
