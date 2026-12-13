import type { Db } from '@cella/org-db'

// What payslip-timesheet's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/hours.ts`, implements it.
export interface Hours {
  // Each payslip of a month's run, by its member, with the minutes of
  // their approved time that month, by member.
  worked(month: string): Promise<{ member: string; minutes: number }[]>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenHours = (tx: Db) => Hours
