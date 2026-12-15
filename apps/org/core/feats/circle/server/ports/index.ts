import type { Db } from '@cella/org-db'
import type { Arranged, Create, Created, Enable, Hide, Saving, Show, Terms } from '../../shared/models/circle.ts'
import type { Evolved } from '../../shared/models/evolve.ts'

// What circle's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/circles.ts`, implements it.
export interface Circles {
  // Creates a circle, issues it its own copy of the default bundle in
  // force on the verdict date, and returns the bundle and each copy with
  // the template it was copied from.
  create(input: Create): Promise<Omit<Created, 'circle'>>
  // Amends a circle's given terms and returns what each was.
  amend(circle: string, given: Terms): Promise<Terms>
  // Arranges the coop's layout at its root by a listing, laying nothing
  // where the root is none or the listing is flawed, and returns the ids
  // of its groups, the layout it replaced and the features installed and
  // waiting as it was arranged.
  arrange(circle: string, features: string): Promise<Omit<Arranged, 'circle'>>
  // Shows a group in a circle, or stops, and returns whether it showed.
  show(input: Show): Promise<boolean>
  // Hides a menu item in a circle, or stops, and returns whether it hid.
  hide(input: Hide): Promise<boolean>
  // Enables a feature in a circle, or stops, and returns whether it was.
  enable(input: Enable): Promise<boolean>
  // Installs the feats the names name not installed yet, and returns
  // them and those installed before.
  install(names: string): Promise<{ feats: string[]; was: string[] }>
  // Retires the feats the names name installed and not retired, kept
  // with the verdict date, and returns them, the grafts joining them and
  // those installed and not retired before.
  retire(names: string): Promise<{ feats: string[]; grafts: string[]; was: string[] }>
  // Sets or clears a circle's icon, and returns whether there is such a
  // circle.
  icon(circle: string, icon: string | null): Promise<boolean>
  // Keeps a view of a collection under its id; a spec that is no object
  // is kept as none.
  keep(view: string, input: Saving): Promise<void>
  // Holds the circles named, in their ids' order, for a write about to
  // touch them.
  hold(circles: string[]): Promise<void>
  // Loads the role named as evolve holds it, none where there is none,
  // with who writes and the verdict date.
  role(id: string): Promise<{ held: Evolved; by: By }>
  // Loads the seats running, none ended yet, under the names given,
  // as evolve holds them, with who writes and the verdict date: a
  // person's membership of the circle where it names no role, their
  // tenure of the role where it does, and a role's membership where it
  // names no person; and, where `fresh`, a new seat's id from the seats'
  // sequence.
  seats(named: Named, fresh: boolean): Promise<{ held: Evolved; seat: number | null; by: By }>
  // Writes what evolve left of the roles, memberships and tenures `from`
  // held: each new one inserted, a role whose terms it changed updated
  // only where they are still as loaded, and a seat it ended ended only
  // where it still runs. False where any changed no row.
  append(next: Evolved, from: Evolved): Promise<boolean>
}

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// The seats a write names: a person's, `member`, as a member of the
// circle where `role` is null or in the role where it is not, or a
// role's membership of the circle, `member` null.
export interface Named {
  circle: string
  member: string | null
  role: string | null
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Circles
