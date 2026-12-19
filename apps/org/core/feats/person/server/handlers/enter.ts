import type { Db } from '@cella/org-db'
import type { Enter } from '../../shared/models/person.ts'
import type { Open } from '../ports/index.ts'
import { evolved, pending } from './evolved.ts'

// Brings someone in, inside a feat's write: an invitation, a hire or a
// person contact names a person by the address they sign with, and makes
// them one if no one holds it yet, with the email and phone it gives.
// Someone already known keeps their name and details, so a worker
// invited to join, or a member a client's contact, is the same person,
// not a second one. Load: the person, where the actor reads them. Evolve:
// someone new made from none, as the feat's entry will enter them. Append:
// them inserted, unless someone holds the address already, which the
// actor may not read; whether the append inserted them tells the feat's
// payload whether it commits to what it gave.
export async function entering(tx: Db, input: Enter, open: Open): Promise<{ person: string; new: boolean }> {
  const people = open(tx)
  const state = await people.load({ person: input.address })
  const today = await people.today()
  if (state.people.has(input.address)) {
    return { person: input.address, new: false }
  }
  const entered = { address: input.address, name: pending(input.name), email: pending(input.email), phone: pending(input.phone) }
  const next = evolved(state, { op: '', actor: '', date: today, payload: {} }, { entered }).people.get(input.address)!
  return { person: input.address, new: await people.enter(next, input) }
}
