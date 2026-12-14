import type { Db } from '@cella/org-db'

// What document-meeting's write needs of storage, said by what the graft
// does and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/minuting.ts`, implements it.
export interface Minuting {
  // The document a meeting's minutes are kept in, none before they begin.
  kept(meeting: string): Promise<string | undefined>
  // Keeps a meeting's minutes in a document.
  keep(meeting: string, document: string): Promise<void>
}

// Opens the port on a write's transaction, so its statements run where
// the handler runs.
export type Open = (tx: Db) => Minuting
