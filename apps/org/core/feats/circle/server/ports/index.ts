import type { Db } from '@cella/org-db'
import type { Created } from '../../shared/models/circle.ts'
import type { Evolved } from '../../shared/models/evolve.ts'

// What circle's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Each load returns what the command names as evolve holds it, on the
// write's transaction with who writes and the verdict date, and `append`
// writes what evolve left of it. Its pg driver, `drivers/pg/circles.ts`,
// implements it.
export interface Circles {
  // Loads the circle named as evolve holds it, as the connection it is
  // opened on reads: opened on the reader's, before the write's
  // transaction, null where there is none or its reader cannot read it.
  load(id: string): Promise<Evolved | null>
  // Who writes and the verdict date, as the write's transaction reads
  // them.
  by(): Promise<By>
  // How many entries the log holds, as the write's transaction reads
  // it: none before the founding.
  logged(): Promise<number>
  // Loads the circle named, none where there is none, held against every
  // other write of it where `lock`.
  circle(id: string, lock: boolean): Promise<{ held: Evolved; by: By }>
  // Issues a circle just made its own copy of the default bundle in force
  // on the verdict date, and returns the bundle and each copy with the
  // template it was copied from.
  furnish(id: string): Promise<Omit<Created, 'circle'>>
  // Loads the coop's layout to arrange at the root `circle`, held against
  // every other arrangement: the root, the layout's groups, menu items
  // and the features it knows, and every circle's shown groups and
  // hidden items; with the layout as spelt, the features installed and
  // those waiting, what is wrong with the listing, and the ids its groups
  // keep where nothing is. Null where the circle is no root.
  layout(circle: string, features: string): Promise<Laid | null>
  // Loads a circle's row of a group shown, a menu item hidden or a
  // feature enabled, held against every other write of the circle's rows,
  // with the circle and the group or the item it names, each held against
  // an arrangement dropping it.
  row(table: Row, circle: string, of: string): Promise<{ held: Evolved; by: By }>
  // Loads the coop's installs, with the feats the names name and the
  // grafts joining those of them installed and not retired.
  installs(names: string): Promise<{ held: Evolved; named: string[]; grafts: string[]; by: By }>
  // Why a coop that has installed nothing may not install the names, as
  // `circle.install_flaw` says it, or null.
  uninstalled(names: string): Promise<string | null>
  // Holds the circles named, in their ids' order, for a write about to
  // touch them.
  hold(circles: string[]): Promise<void>
  // Loads the role named, none where there is none, as the connection it
  // is opened on reads: opened on the reader's, before the write's
  // transaction, none where its reader cannot read it.
  role(id: string): Promise<Evolved>
  // Loads the seats running, none ended yet, under the names given: a
  // person's membership of the circle where it names no role, their
  // tenure of the role where it does, and a role's membership where it
  // names no person; and, where `fresh`, a new seat's id from the seats'
  // sequence.
  seats(named: Named, fresh: boolean): Promise<{ held: Evolved; seat: number | null; by: By }>
  // Loads a person's plain circle membership by its seat id, ended or
  // not, none where there is none, with who writes and the verdict date.
  member(seat: number): Promise<{ held: Evolved; by: By }>
  // Writes what evolve left of what `from` held: a circle, a role, a seat
  // or a view it made inserted; a circle's or a role's terms changed only
  // where they are still as loaded, and its icon; a seat it ended ended
  // only where its end is still as loaded; the layout it arranged laid; a circle's row
  // set or cleared; and a feat installed, retired or reinstated only where
  // the coop's install of it is still as loaded. False where any changed
  // no row.
  append(next: Evolved, from: Evolved): Promise<boolean>
}

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// The layout an arrangement loads, as `layout` returns it.
export interface Laid {
  held: Evolved
  by: By
  was: string
  installed: string[]
  waiting: string[]
  flaw: string | null
  groups: string[]
}

// A circle's rows of the layout and its features: the groups it shows,
// the menu items it hides and the features it enables.
export type Row = 'shown' | 'hidden' | 'enabled'

// The seats a write names: a person's, `member`, as a member of the
// circle where `role` is null or in the role where it is not, or a
// role's membership of the circle, `member` null; a tenure's for the
// record `held` names, or for none where it is null or left out.
export interface Named {
  circle: string
  member: string | null
  role: string | null
  held?: string | null
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the
// rest, so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Circles
