import type { Db } from '@cella/org-db'

// What meeting-motion's write needs of storage, said by what the graft
// does and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/tabling.ts`, implements it.
export interface Tabling {
  // The motion's title as the acting member reads it, none where they
  // read no such motion.
  title(motion: string): Promise<string | undefined>
  // Ties an agenda item of a meeting to the motion it tables.
  tabled(item: number, meeting: string, motion: string): Promise<void>
}

// Opens the port on a write's transaction, so its statements run where
// the handler runs.
export type Open = (tx: Db) => Tabling
