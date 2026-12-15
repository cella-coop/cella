import type { Db } from '@cella/org-db'
import type { DeviceRow, Evolved, PersonRow } from '../../shared/models/evolve.ts'
import type { Enter, Profile } from '../../shared/models/person.ts'

// What a write loads before evolve: the person and the devices it names,
// as evolve holds them, each personal value there as a commitment evolve
// reads only the presence of, and the write's verdict date.
export interface Loaded {
  state: Evolved
  today: string
}

// What person's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/people.ts`, implements it.
export interface People {
  // Loads the person `person` names and the devices `devices` name, by
  // their keys in hex, those the scope holds, with the verdict date.
  load(only: { person?: string; devices?: string[] }): Promise<Loaded>
  // Sets the given fields of the person evolve left, name, email or
  // phone. False where it changed no row.
  profile(next: PersonRow, given: Omit<Profile, 'person'>): Promise<boolean>
  // Inserts the person evolve made, with the name, email and phone
  // given, unless someone holds their address already. False where it
  // inserted none.
  enter(next: PersonRow, given: Enter): Promise<boolean>
  // Inserts the device evolve made, with the label given. False where it
  // inserted none.
  enrol(next: DeviceRow, label: string): Promise<boolean>
  // Revokes the device evolve revoked, on its day, where it is still
  // current. False where it changed no row.
  revoke(next: DeviceRow): Promise<boolean>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => People
