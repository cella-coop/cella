import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day } from '@cella/org-models'
import { departures, inOrder } from '@cella/org-policy/api'
import { canonical, edits, type Fragment } from '@cella/org-body/models'
import { actions } from '../../shared/models/commands.ts'
import { fill } from '../../shared/models/generated.ts'
import type { Frontier, Generate, Generated } from '../../shared/models/document.ts'
import { evolved, generated, hex, judged, loading } from './documents.ts'
import { embedding, merged, snapshot } from './loro.ts'
import type { Loaded, Open } from '../ports/index.ts'

const op = 'document:document:generate' satisfies keyof typeof actions

// Generates a generated document anew from its circle's policies in force
// on the day it reads, in their order, and the defaults of its form the
// circle left, let lapse or never took, around its template, and freezes it: the
// generated blocks are patched onto the draft, keeping the blocks that
// still read the same, and what changed is appended as an update by the
// actor; the result is saved as the next version, citing the motion and
// the day it reads, and adopted on the verdict date, from the binding
// version it loaded, in one write whose log entry commits to the
// version's hash. The day it reads is `document.reads`'s, the later of
// the day the motion's change applies and the day the binding version
// reads, so a generation never goes back.
//
// The document is loaded as its reader reads it, with its generated row
// and binding version, a generation of one not there, or of one they
// cannot read, refused in the same words, and, in its turn on the
// document,
// the version takes the number after the last; `document.generates`' and
// `document.adopts`' rules judge it, so a document not generated is
// refused before anything is written;
// the update's and adoption's numbers are reserved, the generation
// evolved as its event, and appended only where the binding version is
// still the one loaded, its version. The guards still decide:
// `document.adopts`, that the base is still the binding version;
// `document.generates`, that no version before the binding one cites the
// motion, naming the one that does, that the motion changed the circle's policies that
// day and that the version reads those in force on the day it reads; the
// grafts', that the motion closed and passed. A graft runs it once a
// motion's adoption or ending of a policy settles. Its entry carries what
// it wrote: the update, in hex, and its number, where the draft changed,
// the version's number, snapshot, in hex, frontier and version vector,
// the day it reads and the adoption's number, so the fold rebuilds each
// row; and the draft's embeds as its Refs, which core's reference index
// restates, read in its turn on the document, as an edit's are.
export const generating = (input: Generate, author: string, open: Open): Write<Generated, Loaded> => {
  let made: Record<string, unknown> = {}
  return {
    op,
    request: input,
    load: loading(open, input.document),
    state: async (tx, _, loaded) => {
      const documents = open(tx)
      const by = await documents.by()
      const base = loaded.adopted
      const reads = (await documents.reads(input.document, input.day)) ?? input.day
      // Its turn on the document, so the draft it patches, whose embeds it
      // restates and whose next version it numbers, is the last committed.
      await documents.hold(input.document)
      const n = await documents.next(input.document)
      const version = `${input.document}@${n}`
      judged(op, {
        document: input.document,
        motion: input.motion,
        asked: version,
        generated: generated(loaded.state, input.document),
        // Whether another version cites the motion is the guard's, whose
        // refusal names that version.
        cited: null,
        version,
        day: day(reads),
        reads: day(reads),
        receipt: by.receipt,
      })
      const g = loaded.state.generated.get(input.document)!
      const policies = await inOrder(tx, g.circle, reads)
      const doc = await merged(documents, input.document)
      const from = doc.version()
      edits.patch(doc, undefined, fill(g.template as Fragment[], policies, await departures(tx, g.circle, reads)))
      doc.commit()
      const changed = doc.version().compare(from) !== 0
      const frontier = doc.frontiers() as Frontier
      const vv = Object.fromEntries(doc.version().toJSON())
      made = {
        appended: changed ? await documents.number('update') : null,
        update: changed ? hex(doc.export({ mode: 'update', from })) : null,
        n,
        snapshot: hex(snapshot(doc)),
        frontier,
        vv,
        reads,
        adoption: await documents.number('adoption'),
        refs: embedding(await documents.kinds(), input.document, canonical(doc)),
      }
      const next = evolved(loaded.state, op, author, by, { ...made, document: input.document, version, motion: input.motion, base, receipt: by.receipt })
      const wrote = await documents.append(next, loaded)
      if (!wrote) {
        throw refusal(`${input.document} moved on since it was read`)
      }
      return { document: input.document, version, hash: wrote.hash ?? '', base, adopted: by.today, receipt: by.receipt, policies: policies.map((p) => p.id) }
    },
    payload: (v) => ({ ...v, motion: input.motion, day: input.day, ...made }),
  }
}

// Generates documents anew, a call of generations, whole or not.
export async function generate(items: readonly Generate[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Generated>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => generating(i, deps.actor, open)))
}
