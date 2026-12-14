import type { Outcome } from '@cella/org-actions'
import { write, type Deps, type Write } from '@cella/org-db'
import { departures, inOrder } from '@cella/org-policy/api'
import { canonical, edits } from '@cella/org-body/models'
import type { actions } from '../../shared/models/actions.ts'
import { fill } from '../../shared/models/generated.ts'
import type { Frontier, Generate, Generated } from '../../shared/models/document.ts'
import { embedding, merged, snapshot } from './loro.ts'
import type { Open } from '../ports/index.ts'

const op = 'document:document:generate' satisfies keyof typeof actions

// Generates a generated document anew from its circle's policies in force
// on the day it reads, in their order, and the defaults of its form the
// circle left or never took, around its template, and freezes it: the
// generated blocks are patched onto the draft, keeping the blocks that
// still read the same, and what changed is appended as an update by the
// actor; the result is saved as the next version, citing the motion and
// the day it reads, and adopted on the verdict date, from the adopted
// version before it, in one write whose log entry commits to the
// version's hash. The day it reads is `document.reads`'s, the later of
// the day the motion's change applies and the day the adopted version
// reads, so a generation never goes back. The guards decide:
// `document.adopts`, that the base is still the adopted version;
// `document.generates`, that no version before the adopted one cites the
// motion, that it changed the circle's policies that day and that the
// version reads those in force on the day it reads; the grafts', that the
// motion closed and passed. A graft runs it once a motion's adoption or
// ending of a policy settles. Its entry carries what it wrote: the update,
// in hex, and its number, where the draft changed, the version's number,
// snapshot, in hex, frontier and version vector, the day it reads and the
// adoption's number, so the fold rebuilds each row; and the draft's embeds
// as its Refs, which core's reference index restates, read in its turn on
// the document, as an edit's are.
export const generating = (input: Generate, author: string, open: Open): Write<Generated> => {
  let made: Record<string, unknown> = {}
  return {
    op,
    request: input,
    state: async (tx) => {
      const documents = open(tx)
      const g = await documents.generated(input.document)
      if (!g) {
        throw new Error(`${input.document} is not generated from policies`)
      }
      const day = (await documents.reads(input.document, input.day)) ?? input.day
      const policies = await inOrder(tx, g.circle, day)
      // Its turn on the document, so the draft it patches, and whose embeds
      // it restates, is the last committed one.
      await documents.hold(input.document)
      const doc = await merged(documents, input.document)
      const from = doc.version()
      edits.patch(doc, undefined, fill(g.template, policies, await departures(tx, g.circle, day)))
      doc.commit()
      const update = doc.export({ mode: 'update', from })
      let appended: { n: string; update: string } | undefined
      if (doc.version().compare(from) !== 0) {
        appended = await documents.append(input.document, author, update)
      }
      const frontier = doc.frontiers() as Frontier
      const vv = Object.fromEntries(doc.version().toJSON())
      const v = await documents.save(input.document, snapshot(doc), frontier, vv)
      await documents.generation(input.document, v.id, input.motion, day)
      const a = await documents.supersede(input.document, v.id)
      made = {
        appended: appended ? Number(appended.n) : null,
        update: appended?.update ?? null,
        n: v.n,
        snapshot: v.snapshot,
        frontier,
        vv,
        reads: day,
        adoption: Number(a.n),
        refs: await embedding(documents, input.document, canonical(doc)),
      }
      return { document: input.document, version: v.id, hash: v.hash, base: a.base, adopted: a.adopted, receipt: Number(a.receipt), policies: policies.map((p) => p.id) }
    },
    payload: (v) => ({ ...v, motion: input.motion, day: input.day, ...made }),
  }
}

export async function generate(input: Generate, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Generated>> {
  return write(deps, generating(input, deps.actor, open))
}
