import type { Db } from '@cella/org-db'
import type { CommentPost } from '../../shared/models/comment.ts'
import type { Evolved, EvolvedMilestone } from '../../shared/models/evolve.ts'

// What project's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its pg driver, `drivers/pg/projects.ts` and `drivers/pg/threads.ts`,
// implements them.

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

export interface Projects {
  // Whether a project already holds this id, the circle a new one is made
  // in, the one named by its id or the assembly, null where the id names
  // no circle there is, and the coop's base currency, with
  // who writes and the verdict date.
  claim(project: string, circle: string | null): Promise<{ taken: boolean; circle: string | null; base: string; by: By }>
  // Reads a project as evolve holds it, with its milestones, as the
  // connection it is opened on reads: opened on the reader's, before the
  // write's transaction, null where there is none or its reader cannot
  // read it.
  load(project: string): Promise<Evolved | null>
  // Locks a project's row and reads its milestones as they stand under the
  // lock, so the next one added takes the next number, with the coop's
  // base currency, who writes and the verdict date, as the write's
  // transaction reads them.
  hold(project: string): Promise<{ milestones: EvolvedMilestone[]; base: string; by: By }>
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
  // comment; opened on the reader's connection, null too where they cannot
  // read it.
  of(comment: number): Promise<Of | null>
  // A project's owning circle, as the reader's connection reads it: null
  // where there is no such project or its reader cannot read it.
  project(project: string): Promise<string | null>
  // Turns a person's reaction to a comment on or off.
  react(comment: number, person: string, emoji: string, on: boolean): Promise<void>
}

// Opens each port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type OpenProjects = (tx: Db) => Projects
export type OpenThreads = (tx: Db) => Threads
