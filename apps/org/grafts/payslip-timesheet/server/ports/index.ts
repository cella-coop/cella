import type { Db } from '@cella/org-db'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What payslip-timesheet's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/hours.ts`, implements it.
export interface Hours {
  // Each payslip of a month's run, by its member, with the minutes of
  // their approved time that month, by member, with who writes and the
  // verdict date.
  load(month: string): Promise<{ worked: { member: string; minutes: number }[]; by: By }>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenHours = (tx: Db) => Hours
