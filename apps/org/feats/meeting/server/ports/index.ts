import type { Db } from '@cella/org-db'

// An item as the agenda holds it once added: its id, its position, its
// title, presenter and length, and its circle, its meeting's.
export interface Placed {
  id: string
  pos: number
  title: string
  presenter: string
  minutes: number | null
  circle: string
}

// What meeting's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/meetings.ts`, implements it.
export interface Meetings {
  // How many meetings of a circle a day already holds, under its base id
  // or numbered after it.
  taken(base: string): Promise<number>
  // Schedules a meeting under its id in its circle, at its day and time,
  // on the verdict date, and returns its circle and when it meets.
  schedule(id: string, circle: string, title: string, day: string, time: string, place: string, link: string | null): Promise<{ circle: string; at: string }>
  // Whether there is such a meeting.
  exists(meeting: string): Promise<boolean>
  // Adds an item at the end of a meeting's agenda.
  add(meeting: string, title: string, presenter: string, minutes: number | null): Promise<Placed>
  // The positions of a meeting's items but one, in agenda order.
  positions(meeting: string, item: number): Promise<number[]>
  // Moves an item to a position, and returns its circle, none where the
  // meeting has no such item.
  place(meeting: string, item: number, pos: number): Promise<string | undefined>
  // Removes an item, and returns its circle, none where the meeting has
  // no such item.
  remove(meeting: string, item: number): Promise<string | undefined>
  // Holds or cancels a meeting on the verdict date, and returns the day
  // and its circle, none where there is no such meeting.
  settle(meeting: string, status: 'held' | 'cancelled'): Promise<{ settled: string; circle: string } | undefined>
  // Begins a meeting's minutes on the verdict date, the first day
  // standing, and returns the day and its circle, none where there is no
  // such meeting.
  minute(meeting: string): Promise<{ minuted: string; circle: string } | undefined>
  // Locks a meeting's row and returns the hash of its saved body, empty
  // where it has none or there is no such meeting.
  lock(meeting: string): Promise<string>
  // Saves a meeting's body and returns its circle and the snapshot the
  // log keeps, none where there is no such meeting.
  body(meeting: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | undefined>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Meetings
