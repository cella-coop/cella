import type { Db } from '@cella/org-db'
import type { Define, Fill } from '../../shared/models/field.ts'

// What field's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/fields.ts`, implements it.
export interface Fields {
  // Defines a field on a kind of a circle's records by the actor on the
  // verdict date, and returns its id; a define the table would refuse is
  // kept as no row.
  define(input: Define, actor: string): Promise<string>
  // The owning circle of a record, by its Ref, as its feat finds it for
  // a fill; null for a record of a kind that takes no custom fields, or
  // none there is.
  host(record: string): Promise<string | null>
  // Fills a field on a record, by its Ref, in the record's circle, a
  // value of null clearing it, and returns the value's id.
  fill(input: Fill & { circle: string }): Promise<string>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Fields
