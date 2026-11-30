import type { Db } from '@cella/org-db'
import type { Post } from '../../shared/models/comment.ts'
import type { Change, Create, Created, Move } from '../../shared/models/task.ts'

// What task's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/tasks.ts` and `drivers/pg/threads.ts`,
// implements them.

export interface Tasks {
  // Creates a task on the verdict date, numbered by the server, in its
  // table's default circle, and returns its id, the circle it was made
  // in and its day.
  create(input: Create): Promise<Created>
  // Moves a task to a status short of done, reopening a done one, and
  // returns its owning circle; null where there is no such task.
  move(input: Move): Promise<string | null>
  // Sets the priority or the due day, whichever the input names, a due
  // day of null clearing it, and returns its owning circle; null where
  // there is no such task.
  change(input: Change): Promise<string | null>
  // Sets a task done on the verdict date, keeping its first day, and
  // returns that day and its owning circle, or null where there is no
  // such task.
  complete(task: string): Promise<{ completed: string; circle: string } | null>
  // A task's owning circle, or null where there is no such task.
  circle(task: string): Promise<string | null>
  // Locks a task's row and returns the hash of its saved body, empty for
  // none.
  lock(task: string): Promise<string>
  // Saves a task's body and returns its owning circle and the snapshot as
  // the log keeps it, or null where there is no such task.
  save(task: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// A comment's task and its owning circle.
export interface Of {
  task: string
  circle: string
}

export interface Threads {
  // Posts a comment by its author under its write's receipt, a row for
  // each person it mentions whom the coop knows, in the order given, and
  // a reply reopening its root; returns its number and its circle.
  post(input: Post, author: string, mentions: string[]): Promise<{ comment: number; circle: string }>
  // Resolves a root on the verdict date, or reopens it; null where there
  // is no such comment.
  resolve(comment: number, resolved: boolean): Promise<Of | null>
  // A comment's task and circle, or null where there is no such comment.
  of(comment: number): Promise<Of | null>
  // Turns a person's reaction to a comment on or off.
  react(comment: number, person: string, emoji: string, on: boolean): Promise<void>
}

// Opens each port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenTasks = (tx: Db) => Tasks
export type OpenThreads = (tx: Db) => Threads
