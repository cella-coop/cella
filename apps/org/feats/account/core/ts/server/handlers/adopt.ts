import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Adopt, Adopted } from '../../shared/models/terms.ts'
import type { Open } from '../ports/index.ts'

const op = 'account:terms:adopt' satisfies keyof typeof actions

// Copies the capital rule a passed motion adopted into the terms its
// values make, on the verdict date, citing the motion: account-motion
// carries it once the adoption settles. The guards decide:
// `account.adopts` that the terms are what the rule marks and repay an
// exit within five years, the account-motion graft's that the motion
// adopted the rule, and membership-motion's that it passed.
// Adopted terms never change.
export async function adopt(input: Adopt, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Adopted>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => ({ ...input, ...(await open(tx).adopt(input.policy)) }),
    payload: (v) => ({ ...v }),
  })
}
