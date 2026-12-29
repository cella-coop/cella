import type { Db } from '@cella/org-db'
import type { Post } from '../../shared/models/comment.ts'
import type { Evolved } from '../../shared/models/evolve.ts'

// What task's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its pg driver, `drivers/pg/tasks.ts` and `drivers/pg/threads.ts`,
// implements them.

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

export interface Tasks {
  // Reserves a new task's number and names its circle, the assembly's,
  // with who writes and the verdict date.
  claim(): Promise<{ task: string; circle: string; by: By }>
  // Reads a task as evolve holds it, its title left uncommitted, and its
  // owning circle, as the connection it is opened on reads: opened on the
  // reader's, before the write's transaction, null where there is none or
  // its reader cannot read it.
  load(task: string): Promise<{ task: Evolved; circle: string } | null>
  // Who writes and the verdict date, as the write's transaction reads them.
  by(): Promise<By>
  // Writes the task evolve left: a creation, `from` null, inserted in
  // `circle` with its title; a move, a completion or a change only where
  // the task is still in the status `from` was loaded in, its status and
  // completion day as `next` holds them, its priority and due day only
  // where `next` changed them from `from`. False where it changed no row.
  append(next: Evolved, from: Evolved | null, made?: { circle: string; title: string }): Promise<boolean>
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
  // A comment's task and circle, or null where there is no such comment;
  // opened on the reader's connection, null too where they cannot read it.
  of(comment: number): Promise<Of | null>
  // A task's owning circle, as the reader's connection reads it: null
  // where there is no such task or its reader cannot read it.
  task(task: string): Promise<string | null>
  // Turns a person's reaction to a comment on or off.
  react(comment: number, person: string, emoji: string, on: boolean): Promise<void>
}

// Opens each port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type OpenTasks = (tx: Db) => Tasks
export type OpenThreads = (tx: Db) => Threads
