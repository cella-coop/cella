import type { Db } from '@cella/org-db'
import type { Incoming, Recorded, Status } from '../../shared/models/bill.ts'
import type { Evolved } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// A line as a bill recorded it, priced: each quantity and VAT rate as
// its text, since a payload holds no float, its amounts in minor units.
export interface Priced {
  n: number
  description: string
  quantity: string
  unit_price: number
  amount: number
  vat_rate: string
  // Each levy stacked on its VAT, by its key and its rate as its text,
  // where it bears any.
  stacked?: { levy: string; rate: string }[]
}

// What a record needs before evolve makes it: its number, reserved, its
// circle, the one it names or the root's, and its currency, the coop's
// base; the days it bears, its due day filled in where the supplier
// named none; its lines as priced and the amounts they come to, in minor
// units.
export interface Claim {
  bill: string
  circle: string
  currency: string
  issued: string
  due: string
  net: number
  vat: number | null
  total: number
  priced: Priced[]
}

// What bill's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its pg driver, `drivers/pg/bills.ts`, implements it.
export interface Bills {
  // The jurisdiction whose levies a line bears, by its province's ISO
  // 3166-2 code where the coop's record names one, else its country's, as
  // the database's jurisdiction record holds it (the VAT core library's
  // `stack`).
  levying(): Promise<string>
  // Prices a supplier's bill from its lines, reserves its number and
  // names its circle and currency, with who writes and the verdict date;
  // or, where the supplier's reference was recorded already, returns the
  // bill it merges into as its entry keeps it, its figures in minor
  // units.
  claim(input: Incoming): Promise<{ by: By } & ({ merged: Recorded } | { merged: null; claim: Claim })>
  // Reads a bill as evolve holds it, as the connection it is opened on
  // reads: opened on the reader's, before the write's transaction, null
  // where there is none or its reader cannot read it.
  load(bill: string): Promise<Evolved | null>
  // Who writes and the verdict date, as the write's transaction reads them.
  by(): Promise<By>
  // Writes the bill evolve left: a record, `from` null, inserted with its
  // lines as priced, unless another write recorded the same supplier's
  // reference since; a move only where the bill is still in `from`, the
  // status it was loaded in. False where it changed no row.
  append(next: Evolved, from: Status | null, priced?: Priced[]): Promise<boolean>
  // Locks a bill's row and returns the hash of its saved body, empty for
  // none.
  lock(bill: string): Promise<string>
  // Saves a bill's body and returns its owning circle and the snapshot as
  // the log keeps it, or null where there is no such bill.
  save(bill: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Bills
