import type { Db } from '@cella/org-db'

// What payslip's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/payslips.ts`, implements it.
export interface Payslips {
  // The one currency of a month's dues, refusing a month whose salaries
  // name several.
  currency(month: string): Promise<string>
  // Prepares a month's run on the verdict date and returns its day.
  prepare(month: string): Promise<string | undefined>
  // Makes the month's payslips, each what `payslip.due` says its member
  // is due.
  fill(month: string): Promise<void>
  // Each payslip of a month, by member, its figures in minor units.
  figures(month: string): Promise<{ member: string; currency: string; gross: number; employee: number; employer: number; net: number }[]>
  // How many payslips a month's run holds, their gross and its one
  // currency.
  tally(month: string): Promise<{ payslips: number; gross: number; currency: string }>
  // Sets the minutes of each payslip of a month whose member is given, and
  // returns their sum.
  time(month: string, minutes: { member: string; minutes: number }[]): Promise<number>
  // Approves a month's run by the approver on the verdict date and returns
  // its day.
  approve(month: string, approver: string): Promise<string | undefined>
  // Pays a month's run on the verdict date and returns its day.
  pay(month: string): Promise<string | undefined>
  // Locks a payslip's row and returns the hash of its saved body, empty
  // for none.
  lock(payslip: string): Promise<string>
  // Saves a payslip's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such payslip.
  save(payslip: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Payslips
