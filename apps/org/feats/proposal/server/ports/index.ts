import type { Db } from '@cella/org-db'
import type { CommentPost } from '../../shared/models/comment.ts'
import type { Draft, Drafted } from '../../shared/models/proposal.ts'

// What proposal's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/proposals.ts` and
// `drivers/pg/threads.ts`, implements them.

export interface Proposals {
  // Drafts a proposal on the verdict date, numbered by the server, in
  // the circle it names or the assembly, its drafter its first author;
  // returns it as its entry keeps it.
  draft(input: Draft, drafter: string): Promise<Drafted>
  // A proposal's owning circle, or null where there is no such proposal;
  // opened on the reader's connection, null too where they cannot read it.
  circle(proposal: string): Promise<string | null>
  // Locks a proposal's row and returns its owning circle, or null where
  // there is no such proposal.
  hold(proposal: string): Promise<string | null>
  // Freezes a proposal's saved text as its next revision on the verdict
  // date, with its note, and returns its number and hash; null where it
  // has no text yet.
  revise(proposal: string, note: string): Promise<{ n: number; hash: string } | null>
  // Opens a draft on the verdict date and returns that day; null where
  // it is no draft.
  publish(proposal: string): Promise<string | null>
  // Withdraws a draft or an open proposal on the verdict date and
  // returns that day; null where it is neither.
  withdraw(proposal: string): Promise<string | null>
  // Adds a person the coop knows as another author from the verdict
  // date and returns that day; null where they author it already or the
  // coop knows no such person.
  add(proposal: string, person: string): Promise<string | null>
  // Adopts an open proposal at a revision it holds on the verdict date,
  // citing the motion, and returns that day; null where it is not open
  // or holds no such revision.
  adopt(proposal: string, revision: number, motion: string): Promise<string | null>
  // Locks a proposal's row and returns the hash of its saved body, empty
  // for none.
  lock(proposal: string): Promise<string>
  // Saves a proposal's body and returns its owning circle and the
  // snapshot as the log keeps it, in hex, or null where there is no such
  // proposal.
  save(proposal: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: string } | null>
}

// A comment's proposal and its owning circle.
export interface Of {
  proposal: string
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
  // A comment's proposal and circle, or null where there is no such
  // comment; opened on the reader's connection, null too where they cannot
  // read it.
  of(comment: number): Promise<Of | null>
  // A proposal's owning circle, as the reader's connection reads it: null
  // where there is no such proposal or its reader cannot read it.
  proposal(proposal: string): Promise<string | null>
  // Turns a person's reaction to a comment on or off.
  react(comment: number, person: string, emoji: string, on: boolean): Promise<void>
}

// Opens each port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type OpenProposals = (tx: Db) => Proposals
export type OpenThreads = (tx: Db) => Threads
