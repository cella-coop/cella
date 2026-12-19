import type { Outcome } from '@cella/org-commands'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/commands.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { OpenProposals } from '../ports/index.ts'
import { loading } from './proposal.ts'

type Command = keyof typeof actions

// Saves a proposal's body: the merged snapshot an editor's browser signs, with
// who contributed since the last save, each of whom the feat's guard asks
// holds `discuss` in the proposal's circle, as the saver must. The
// proposal is loaded as its saver reads it first, one they cannot read
// refused as one not there. The payload names the circle the handler
// read, which the power's guard reads. Its `base`, the hash of the saved
// body the browser merged, goes in the payload with `replaced`, the hash
// of the body it replaces, read under the row's lock; the feat's guard
// refuses the save where they differ, so a stale snapshot never erases
// another editor's save. A snapshot with no canonical form is refused by
// the column. It reaches the database only through the Proposals port.
export async function saveBody(input: BodySave, deps: Deps, open: OpenProposals): Promise<Outcome<(typeof actions)['proposal:body:save'], BodySaved>> {
  let snapshot = ''
  let replaced = ''
  return write(deps, {
    op: 'proposal:body:save' satisfies Command,
    request: input,
    load: loading(input.proposal, open),
    state: async (tx) => {
      const proposals = open(tx)
      replaced = await proposals.lock(input.proposal)
      const saved = await proposals.save(input.proposal, input.snapshot)
      if (!saved) {
        throw refusal(`no proposal ${input.proposal}`)
      }
      snapshot = saved.snapshot
      return { proposal: input.proposal, circle: saved.circle }
    },
    // The log keeps the snapshot, in hex, which its fold sets the body to,
    // the base it was merged from and the hash of the body it replaced, and
    // who contributed to it since the last.
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  })
}
