import type { Db } from '@cella/org-db'
import type { Arranged, Create, Created, Duties, Enable, Hide, Make, Saving, Show, Terms } from '../../shared/models/circle.ts'
import type { Add, Added, Remove, Removed, RoleSeat } from '../../shared/models/seat.ts'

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
  // Makes a role, its id taken by no circle or role.
  make(input: Make): Promise<void>
  // Amends a role's given duties and returns what each was.
  remake(role: string, given: Duties): Promise<Duties>
  // Seats a person in a circle, in a role or as a member, from the
  // verdict date.
  seat(input: Add): Promise<Added>
  // Ends a person's seat on the verdict date, a seat of none where none
  // runs.
  unseat(input: Remove): Promise<Removed>
  // Seats a role in a circle from the verdict date.
  seatRole(input: RoleSeat): Promise<Added>
  // Ends a role's seat on the verdict date, a seat of none where none
  // runs.
  unseatRole(input: RoleSeat): Promise<Removed>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Circles
