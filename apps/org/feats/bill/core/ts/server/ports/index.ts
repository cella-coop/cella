import type { Db } from '@cella/org-db'
import type { Acted, Incoming, Recorded } from '../../shared/models/bill.ts'

// A line as a bill recorded it, priced: each quantity and VAT rate as
// its text, since a payload holds no float, its amounts in minor units.
export interface Priced {
  n: number
  description: string
  quantity: string
  unit_price: number
  amount: number
  vat_rate: string
}

// What a recording made: the days the bill bears, its due day filled in
// where the supplier named none, and its lines as priced.
export interface Made {
  issued: string
  due: string
  priced: Priced[]
}

// What bill's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/bills.ts`, implements it.
export interface Bills {
  // Records a supplier's bill and its lines, as the recorder on the
  // verdict date, its amounts computed from its lines, in the circle it
  // names or the root's, and returns it as its entry keeps it, its
  // figures in cents; with what it made, or null where the supplier's
  // reference was recorded already and it merged into that bill.
  record(input: Incoming, recorder: string): Promise<{ recorded: Recorded; made: Made | null }>
  // Moves a bill to a status on the verdict date, an approval by the
  // approver it names, and returns its owning circle, its total and the
  // day, or null where there is no such bill.
  move(bill: string, to: 'approved' | 'paid', approver?: string): Promise<Acted | null>
  // Locks a bill's row and returns the hash of its saved body, empty for
  // none.
  lock(bill: string): Promise<string>
  // Saves a bill's body and returns its owning circle and the snapshot as
  // the log keeps it, or null where there is no such bill.
  save(bill: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Bills
