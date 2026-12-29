import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What a salaried member is due for a month, its figures in minor units,
// as `payslip.due` says.
export interface Due {
  member: string
  currency: string
  gross: number
  employee: number
  employer: number
  net: number
}

// What payslip's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/payslips.ts`, implements it.
export interface Payslips {
  // The one currency of a month's dues, refusing a month whose salaries
  // name several.
  currency(month: string): Promise<string>
  // What each salaried member is due for a month, by member.
  dues(month: string): Promise<Due[]>
  // Reads a month's run as evolve holds it, its payslips left out, which
  // an approval and a payment leave as they are, as the connection it is
  // opened on reads: opened on the reader's, before the write's
  // transaction, null where there is none or its reader cannot read it;
  // on the write's transaction, which sees every run, null where there is
  // none.
  load(month: string): Promise<Evolved | null>
  // Whether a payslip is there as the connection it is opened on reads:
  // opened on the reader's, false where its reader cannot read it.
  there(payslip: string): Promise<boolean>
  // Who writes and the verdict date, as the write's transaction reads them.
  by(): Promise<By>
  // Writes the run evolve left and returns its owning circle: one `from`
  // did not hold inserted with a payslip for each member it names, each
  // the figures `dues` gives that member; one it held updated only where
  // it is still approved and paid as `from` loaded it, its version,
  // setting only the days `next` changed. Null where a version moved.
  append(next: Evolved, from: Evolved | null, dues: Due[]): Promise<string | null>
  // How many payslips a month's run holds, their gross and its one
  // currency.
  tally(month: string): Promise<{ payslips: number; gross: number; currency: string }>
  // Sets the minutes of each payslip of a month whose member is given, and
  // returns their sum.
  time(month: string, minutes: { member: string; minutes: number }[]): Promise<number>
  // Locks a payslip's row and returns the hash of its saved body, empty
  // for none.
  lock(payslip: string): Promise<string>
  // Saves a payslip's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such payslip.
  save(payslip: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Payslips
