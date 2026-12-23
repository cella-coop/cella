import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { day } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import type { Revoke, Revoked } from '../../shared/models/device.ts'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'
import { held, ownDevice, revokedHere } from '../../shared/models/rules.ts'
import { decided, evolved, refusing, short } from './evolved.ts'

const op = 'person:device:revoke' satisfies keyof typeof actions

// Revokes a device on the verdict date. Load: the device, as its revoker
// reads it, before the write's transaction, none refused there; then the
// verdict date, on the write's transaction. Decide: another person's or
// one revoked before today refused in `person.revokes`' words, and one
// revoked today already a retry, which writes nothing and answers no day;
// the revocation read as the event its entry will be, evolved and judged
// by person's rules. Append: the device revoked where it is still
// current, so one another write revoked since its load is refused.
// Signed from another of the person's devices: the keyring reads the
// write's own state, so a device revoking itself is no longer current
// when the notary checks it.
const revocation = (input: Revoke, actor: string, open: Open): Write<Revoked, Evolved> => ({
  op,
  request: input,
  load: async (db) => {
    const state = await open(db).load({ devices: [String(input.key ?? '').toLowerCase()] })
    if (!state.devices.size) {
      throw refusing(held, { named: short(input.key) })
    }
    return state
  },
  state: async (tx, _, state) => {
    const key = String(input.key ?? '').toLowerCase()
    const people = open(tx)
    const today = await people.today()
    const was = state.devices.get(key)!
    if (was.address !== actor) {
      throw refusing(ownDevice, { named: short(key) })
    }
    if (was.revoked === today) {
      return { key, revoked: '' }
    }
    if (was.revoked !== null) {
      throw refusing(revokedHere, { named: short(key) })
    }
    const next = evolved(state, { op, actor, date: today, payload: { key, revoked: today } }).devices.get(key)!
    decided(op, { named: short(key), key: next.key, holder: next.address, revoked: next.revoked === null ? null : day(next.revoked), actor, today: day(today) })
    if (!(await people.revoke(next))) {
      throw refusing(revokedHere, { named: short(key) })
    }
    return { key, revoked: today }
  },
  payload: (v) => ({ ...v }),
})

// Revokes devices, a call of them, each its own.
export function revokeDevice(items: readonly Revoke[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Revoked>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => revocation(i, deps.actor, open)))
}

// Revokes a device of the address named, inside a child's write, as
// `enrolling` enrols one: whoever answers for an agent revokes its
// device, an agent having no other device to revoke it from. Load: the
// device and the verdict date, one not enrolled, of another address or
// revoked already refused. Evolve: the device revoked today, as the
// child's entry will revoke it. Append: it revoked where it is still
// current. The child's guard checks who may, and that its write revoked
// it.
export async function revoking(tx: Db, input: { address: string; key: string }, open: Open): Promise<{ revoked: string }> {
  const key = String(input.key ?? '').trim().toLowerCase()
  const people = open(tx)
  const state = await people.load({ devices: [key] })
  const today = await people.today()
  const was = state.devices.get(key)
  if (!was || was.address !== input.address) {
    throw refusal(`no device ${short(key)} is enrolled for the address named`)
  }
  if (was.revoked !== null) {
    throw refusal(`device ${short(key)} was revoked on ${was.revoked} already`)
  }
  const next = evolved(state, { op: '', actor: '', date: today, payload: {} }, { revoked: { key } }).devices.get(key)!
  if (!(await people.revoke(next))) {
    throw refusal(`device ${short(key)} was not revoked by this write`)
  }
  return { revoked: today }
}
