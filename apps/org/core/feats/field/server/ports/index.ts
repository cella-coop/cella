import type { Db } from '@cella/org-db'
import type { FieldRow, ValueRow } from '../../shared/models/evolve.ts'

// What a define needs before evolve makes its field: its number,
// reserved, the write's verdict date, and the kind it names if a field
// socket plugs it, null where none does.
export interface Claim {
  field: string
  today: string
  socket: string | null
}

// What field's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its pg driver, `drivers/pg/fields.ts`, implements it.
export interface Fields {
  // Reserves a field's number, with the verdict date and the field socket
  // of the kind a define names.
  claim(kind: string): Promise<Claim>
  // Inserts the field evolve made. False where it changed no row.
  define(next: FieldRow): Promise<boolean>
  // The owning circle of a record, by its Ref, as its feat finds it for
  // a fill, as the connection it is opened on reads: null for a record of
  // a kind that takes no custom fields, or none there is, or, opened on
  // the reader's, one its reader cannot read.
  host(record: string): Promise<string | null>
  // Reserves a fill's number.
  reserve(): Promise<string>
  // Inserts the fill evolve made, a value of null clearing its field on
  // the record. False where it changed no row.
  fill(next: ValueRow): Promise<boolean>
}

// Opens the port on a connection: on the reader's for a fill's load, which
// reads as they do, and on the transaction a write hands its state for
// the rest, so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Fields
