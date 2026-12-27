import type { Db } from '@cella/org-db'
import type { Propose } from '@cella/org-motion/models'
import type { Replaced } from '../../shared/models/evolve.ts'
import type { Carried } from '../../shared/models/founding.ts'

// The circle that decides an employee's application, the coop's assembly,
// and the applicant's name, null where they have none yet.
export interface Applying {
  decider: string
  name: string | null
}

// The circle that decides what a member's or a circle's page proposes,
// and the names its title reads: the member's, the circle's and the
// role's, each null where the proposal names none.
export interface Deciding {
  decider: string
  member: string | null
  circle: string | null
  role: string | null
}

// An action a passing motion carries out, in the order proposed, and the
// motion's circle.
export interface Carrying {
  n: number
  kind: string
  args: Record<string, string | number | null | undefined>
  circle: string
}

// What membership-motion's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/motions.ts`, implements it.
export interface Motions {
  // The procedure the motion's requirements fix on the verdict date,
  // null where no one procedure meets them all.
  required(circle: string, actions: Propose['actions']): Promise<string | null>
  // The id a role made by that name takes, past every circle's and role's
  // and those already taken.
  roleKey(name: string, taken: string[]): Promise<string>
  // The assembly, which decides an application, and the applicant's name;
  // none where the coop has no assembly.
  applying(member: string): Promise<Applying | undefined>
  // The circle that decides a seat in `circle` or, with none, a
  // membership, and the names the title reads; none where the coop has no
  // assembly.
  deciding(circle: string | null, member: string | null, role: string | null): Promise<Deciding | undefined>
  // The circles the motion's actions lock: an arrangement's root, a row's
  // circle and an amendment's.
  locks(motion: string): Promise<string[]>
  // What the motion carries out, once it has closed and passed.
  carrying(motion: string): Promise<Carrying[]>
  // What the motion's changes of core's circles replaced, as evolve holds
  // it, by its key.
  replaced(motion: string): Promise<Map<string, Replaced>>
  // Writes the row evolve made: a change's row is kept once, its first,
  // so it checks no version.
  keep(row: Replaced): Promise<void>
  // The rows the founding carries in and their Refs.
  carried(): Promise<Pick<Carried, 'carried' | 'refs'>>
}

// Opens the port on a connection or a write's transaction, so its
// statements run where the handler runs.
export type Open = (tx: Db) => Motions
