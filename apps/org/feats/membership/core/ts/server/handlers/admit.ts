import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Db, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Admit, Admitted } from '../../shared/models/member.ts'
import type { Open } from '../ports/index.ts'
import { moving } from './member.ts'

const op = 'membership:member:admit'

// Each handler reaches the database only through the Members port, which
// `open` opens on the write's transaction; the api hands it the pg driver.

// Makes an invited member active, since the verdict date, with their
// shares: loads the membership, evolves it by the admission and appends
// it (`moving`). A member admitted already, even that day, suspended or
// exited is refused before evolve, in the lifecycle trigger's words, and
// an address no membership holds in `membership.admitted`'s. A graft that
// admits as part of another write, as the close of the motion that
// admits, runs this inside that write's transaction.
export async function admitting(tx: Db, input: Admit, open: Open): Promise<Admitted> {
  const next = await moving(open(tx), op, { member: input.member, shares: input.shares }, () => refusal('the write names no member'))
  return { member: input.member, since: next.since ?? '' }
}

// The admission as a write of its own, citing the motion. The guards on
// this op decide: `membership.admitted` that the write did so, the
// membership-motion graft's that the cited motion admits, and
// membership-motion's that it closed and passed on its roll.
export async function admit(input: Admit, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Admitted>> {
  const w: Write<Admitted> = {
    op,
    request: input,
    state: (tx) => admitting(tx, input, open),
    payload: () => ({ ...input }),
  }
  return write(deps, w)
}
