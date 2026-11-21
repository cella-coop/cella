// The graft's write, its reaction, its reads and its slice, which the
// shell mounts: on a motion's page, the proposals it weighs and one more
// to weigh beside them; on the New motion form, the proposals a motion may
// adopt; on the proposals, each one's stage and the motion weighing it,
// and on a proposal's page the motions that weighed it; and, once a
// passing motion closes, the proposal it adopts adopted.
import { action, type Form, type Slice } from '@cella/org-db'
import { carried, consider } from '../handlers/consider.ts'
import { offered, onMotion, onProposal, stages } from '../drivers/considered.ts'
import type { Consider } from '../models/consideration.ts'

export { carried, consider } from '../handlers/consider.ts'
export { offered, onMotion, onProposal, weighed } from '../drivers/considered.ts'

// A proposal for a motion to weigh, by its revision, `p-3@2`, as the
// motion page's picker sends it.
export function considering(form: Form, motion: string): Consider {
  const revision = form.get('revision')
  const m = revision.match(/^(p-\d+)@(\d+)$/)
  if (!m) {
    throw new Error('choose a proposal for the motion to weigh')
  }
  return { motion, proposal: m[1], revision: Number(m[2]) }
}

export const slice: Slice = {
  name: 'motion-proposal',
  extends: {
    motions: {
      about: async (db) => ({ proposals: await offered(db) }),
      item: (db, motion) => onMotion(db, motion),
      actions: {
        consider: action('motion-proposal:proposal:consider', (form, id) => considering(form, id ?? ''), consider),
      },
    },
    proposals: {
      list: stages,
      item: (db, proposal) => onProposal(db, proposal),
    },
  },
  on: {
    'motion:motion:close': carried,
  },
}
