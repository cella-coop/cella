import type { Db } from '@cella/org-db'
import type { CommentPost } from '../../shared/models/comment.ts'
import type { Create } from '../../shared/models/project.ts'

// What project's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/projects.ts` and `drivers/pg/threads.ts`,
// implements them.

export interface Projects {
  // Whether a project already holds this id.
  taken(project: string): Promise<boolean>
  // Starts a project under this id on the verdict date, in the circle it
  // names or the assembly; returns the day it started and its owning
  // circle.
  create(project: string, input: Create): Promise<{ started: string; circle: string }>
  // Locks a project's row and returns its owning circle, or null where
  // there is no such project.
  hold(project: string): Promise<string | null>
  // Appends a milestone, numbered after the last, and returns its number.
  add(project: string, title: string, due: string | null): Promise<number>
  // Completes a milestone on the verdict date, keeping its first day, and
  // returns that day and its circle; null where there is no such
  // milestone.
  complete(project: string, n: number): Promise<{ completed: string; circle: string } | null>
  // Sets a project's budget and returns its circle and currency, or null
  // where there is no such project.
  budget(project: string, amount: number): Promise<{ circle: string; currency: string } | null>
  // Archives a project on the verdict date, keeping its first day, and
  // returns that day and its circle; null where there is no such project.
  archive(project: string): Promise<{ archived: string | null; circle: string } | null>
  // Sets or clears a project's own icon and returns its circle, or null
  // where there is no such project.
  icon(project: string, icon: string | null): Promise<string | null>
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
