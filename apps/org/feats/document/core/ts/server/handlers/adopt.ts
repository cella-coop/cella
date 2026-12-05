import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Adopt, Adopted } from '../../shared/models/document.ts'
import type { Open } from '../ports/index.ts'

const op = 'document:document:adopt' satisfies keyof typeof actions

// Makes a version binding, on the verdict date; the log commits to the
// version's hash, the content adopted, and carries the adoption's
// number, which orders two of one write. The guards on this op decide:
// `document.adopts`, that the version is the document's and its base is
// still the adopted version; the grafts', that the cited motion asks
// for this content, closed and passed.
export async function adopt(input: Adopt, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Adopted>> {
  let adoption = 0
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const r = await open(tx).adopt(input.document, input.version, input.base)
      adoption = Number(r.n)
      return { document: input.document, version: input.version, hash: r.hash ?? '', adopted: r.adopted, receipt: Number(r.receipt) }
    },
    payload: (v) => ({ ...v, base: input.base, motion: input.motion, adoption }),
  })
}
