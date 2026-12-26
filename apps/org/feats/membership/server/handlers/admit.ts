import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { joining } from '@cella/org-circle/api'
import { actions } from '../../shared/models/commands.ts'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Admit, Admitted } from '../../shared/models/member.ts'
import { known } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'
import { loading, moving } from './member.ts'

const op = 'membership:member:admit'

// Each handler reaches the database only through the Members port, which
// `open` opens on the reader's connection for its load and on the write's
// transaction for the rest; the api hands it the pg driver.

// An address no membership holds, or one its reader cannot read, refused
// in its rule's words, as `membership.admitted` says them.
const none = () => refusal(known.refuse.reason, known.refuse.fix)

// Makes an invited member active, since the verdict date, with their
// shares, from the membership as it was loaded: evolves it by the
// admission and appends it (`moving`). A member admitted already, even
// that day, suspended or exited is refused before evolve, in the
// lifecycle trigger's words. Then makes them a member of the root circle
// by core's published circle membership write (`joining`), by a motion of
// whatever circle or by none, so the root circle counts them while
// membership says they are active: a plain circle membership, or, while
// the root circle holds the role `member`, as Lanterne's does, a tenure
// of it there, which the mandates design's next increment retires.
const admitted = async (tx: Db, input: Admit, open: Open, s: Evolved): Promise<Admitted> => {
  const next = await moving(open(tx), op, { member: input.member, shares: input.shares }, s)
  const root = await open(tx).root()
  if (!root.circle) {
    throw refusal('the coop has no root circle to admit a member into', 'Found the coop first.')
  }
  const joined = await joining(tx, { circle: root.circle, member: input.member, role: root.role })
  return { member: input.member, since: next.since ?? '', circle: root.circle, role: root.role, seat: joined.seat }
}

// The admission inside another write's transaction, the membership loaded
// on it: a graft that admits as part of another write, as the close of
// the motion that admits, runs this.
export async function admitting(tx: Db, input: Admit, open: Open): Promise<Admitted> {
  return admitted(tx, input, open, await loading(input.member, open, none)(tx))
}

// The admission as a write of its own, citing the motion, the membership
// loaded as its reader. The guards on this op decide:
// `membership.admitted` that the write did so, the membership-motion
// graft's that the cited motion admits, and membership-motion's that it
// closed and passed on its roll.
const admission = (input: Admit, open: Open): Write<Admitted, Evolved> => ({
  op,
  request: input,
  load: loading(input.member, open, none),
  state: (tx, _, s) => admitted(tx, input, open, s),
  payload: (v) => ({ ...input, circle: v.circle, role: v.role, seat: v.seat }),
})

// Admissions, a call of them, each standing alone.
export async function admit(items: readonly Admit[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Admitted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => admission(i, open)))
}
