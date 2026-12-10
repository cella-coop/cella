import type { Db } from '@cella/org-db'
import type { Enrol } from '../../shared/models/device.ts'
import type { Enter, Profile } from '../../shared/models/person.ts'

// What person's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/people.ts`, implements it.
export interface People {
  // Sets a person's given fields, name, email or phone; none given sets
  // none.
  profile(person: string, fields: Omit<Profile, 'person'>): Promise<void>
  // Enters a person by their address, with the email and phone given,
  // unless someone holds it already, and returns whether they are new.
  enter(input: Enter): Promise<boolean>
  // Whether a device key is enrolled already, to anyone.
  enrolled(key: string): Promise<boolean>
  // Enrols a device on the verdict date, by the device that signed, and
  // returns its day, empty where the key was enrolled already; or, by
  // none, a person's first device, which a key enrolled already refuses.
  enrol(input: Enrol, by: string | null): Promise<string>
  // Revokes a current device on the verdict date and returns its day,
  // empty where there is none.
  revoke(key: string): Promise<string>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => People
