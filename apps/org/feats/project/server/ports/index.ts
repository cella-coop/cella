import type { Db } from '@cella/org-db'
import type { CommentPost } from '../../shared/models/comment.ts'
import type { Evolved } from '../../shared/models/evolve.ts'

// What project's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/projects.ts` and `drivers/pg/threads.ts`,
// implements them.

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

export interface Projects {
  // Whether a project already holds this id, the circle a new one is made
  // in, the one named or the assembly, and the coop's base currency, with
  // who writes and the verdict date.
  claim(project: string, circle: string | null): Promise<{ taken: boolean; circle: string; base: string; by: By }>
  // Locks a project's row and reads it as evolve holds it, with its
  // milestones, and the coop's base currency, with who writes and the
  // verdict date; the project null where there is none.
  load(project: string): Promise<{ project: Evolved | null; base: string; by: By }>
  // Writes the project evolve left: a creation, `from` null, inserted; any
  // other only where the project is still as archived as `from` was
  // loaded, its version, its budget, icon and archive day where `next`
  // changed them from `from`, the milestone `next` added inserted, and the
  // completion day `next` gave set. False where its version moved.
  append(next: Evolved, from: Evolved | null): Promise<boolean>
  // Locks a project's row and returns the hash of its saved body, empty
  // for none.
  lock(project: string): Promise<string>
  // Saves a project's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such project.
  save(project: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// A comment's project and its owning circle.
export interface Of {
  project: string
  circle: string
}

export interface Threads {
  // Posts a comment by its author under its write's receipt, a row for
  // each person it mentions whom the coop knows, in the order given, and
  // a reply reopening its root; returns its number and its circle.
  post(input: CommentPost, author: string, mentions: string[]): Promise<{ comment: number; circle: string }>
  // Resolves a root on the verdict date, or reopens it; null where there
  // is no such comment.
  resolve(comment: number, resolved: boolean): Promise<Of | null>
  // A comment's project and circle, or null where there is no such
  // comment.
  of(comment: number): Promise<Of | null>
  // Turns a person's reaction to a comment on or off.
  react(comment: number, person: string, emoji: string, on: boolean): Promise<void>
}

// Opens each port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenProjects = (tx: Db) => Projects
export type OpenThreads = (tx: Db) => Threads
