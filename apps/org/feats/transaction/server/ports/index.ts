import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Accounts } from '../../shared/models/accounts.ts'
import type { Role } from '../../shared/models/jurisdiction.ts'
import type { Filed, Obligation, VatReturn } from '../../shared/models/vat-return.ts'

// What a posting reads of the whole, inside its write's transaction: the
// journal's counter's last number, the coop's base currency and the
// write's verdict date.
export interface Head {
  last: number
  base: string
  today: string
}

// What transaction's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/entries.ts`, implements it.
export interface Entries {
  // Reads an entry as evolve holds it, with its lines, a person's figure
  // as an uncommitted commitment, as the connection it is opened on reads:
  // opened on the reader's, before the write's transaction, null where
  // there is none or its reader cannot read it.
  load(entry: string): Promise<Evolved | null>
  // Reads the journal's counter, the coop's base currency and the verdict
  // date, as the write's transaction reads them.
  head(): Promise<Head>
  // Writes the entry evolve made, under its id, and its lines, each a
  // person's with the figure `figures` names at its place, ordered by a
  // receipt, only where the journal's counter is still `last`, its
  // version; returns its receipt, or null where another posting moved the
  // journal since.
  append(next: Evolved, last: number, figures: number[]): Promise<{ receipt: string } | null>
  // The code each role stands for in the jurisdiction's chart, read as
  // `transaction.code` reads it.
  codes<R extends Role>(roles: readonly R[]): Promise<{ role: R; code: string }[]>
  // Locks an entry's row and returns the hash of its saved body, empty for
  // none.
  lock(transaction: string): Promise<string>
  // Saves an entry's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such entry.
  save(transaction: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
  // Reads the VAT return for the days from `start` to `finish`, each an
  // ISO day, from the journal as the connection reads it, as
  // `transaction.vat_return` reads it.
  vatReturn(start: string, finish: string): Promise<VatReturn>
  // Reads the accounts for the days from `start` to `finish`, each an ISO
  // day, from the journal as the connection reads it: each code's movement
  // and balance, as `transaction.accounts` reads them, gathered by the
  // jurisdiction data's codes, under the society's legal name.
  accounts(start: string, finish: string): Promise<Accounts>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type OpenEntries = (tx: Db) => Entries

// What filing a VAT return needs of the tax authority (index.md, "VAT
// return"), said by what the feat does: its Making Tax Digital driver,
// `drivers/mtd/`, implements it over HMRC's API, opened by its caller on
// HMRC's grant.
export interface Filing {
  // The obligations HMRC holds open of the VAT registration `vrn`.
  obligations(vrn: string): Promise<Obligation[]>
  // Submits the return for the period under `periodKey`, finalised, and
  // answers HMRC's receipt; refused with HMRC's status, code and message
  // where HMRC refuses it.
  submit(vrn: string, periodKey: string, r: VatReturn): Promise<Filed>
}
