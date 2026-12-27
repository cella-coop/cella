import type { Db } from '@cella/org-db'
import type { DeviceRow, Evolved, PersonRow } from '../../shared/models/evolve.ts'
import type { Enter, Profile } from '../../shared/models/person.ts'

// What person's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its pg driver, `drivers/pg/people.ts`, implements it.
export interface People {
  // Loads the person `person` names and the devices `devices` name, by
  // their keys in hex, those the scope holds, as evolve holds them, each
  // personal value there as a commitment evolve reads only the presence
  // of; as the connection it is opened on reads: opened on the reader's,
  // before the write's transaction, none its reader cannot read.
  load(only: { person?: string; devices?: string[] }): Promise<Evolved>
  // The write's verdict date, as its transaction reads it.
  today(): Promise<string>
  // How many entries the log holds, as the write's transaction reads
  // it: none before the founding.
  logged(): Promise<number>
  // Sets the given fields of the person evolve left, name, email or
  // phone. False where it changed no row.
  profile(next: PersonRow, given: Omit<Profile, 'person'>): Promise<boolean>
  // Sets whether the person evolve left opted their own figures into open
  // books' disclosure rule. False where it changed no row.
  disclose(next: PersonRow): Promise<boolean>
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

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the
// rest, so its statements run inside the notary's transaction.
export type Open = (tx: Db) => People
