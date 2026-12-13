import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import { canonical } from '@cella/org-body/models'
import type { actions } from '../../shared/models/actions.ts'
import type { Edit, Edited } from '../../shared/models/document.ts'
import { evolved, found, generated, hex, judged } from './documents.ts'
import { embedding, holding, reading, type Embeds } from './loro.ts'
import type { Open } from '../ports/index.ts'

const op = 'document:document:edit' satisfies keyof typeof actions

// Appends a Loro update to the document's log. Confluent: Loro merges
// concurrent updates in any order, so no guard orders them, and the
// append checks no version. The update must import onto the draft and
// leave it a document of blocks, one with a canonical form; bytes that
// are not, are a fault of the caller, thrown rather than logged. Then:
// the document loaded, an edit of one not there refused, and of a
// generated one refused by `document.handmade`'s rule; the update's
// number reserved and the draft's embeds read in its turn on the
// document; the edit evolved as its event and appended.
export async function edit(input: Edit, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Edited>> {
  const { doc, seen } = await reading(open(deps.db), input.document)
  try {
    doc.import(input.update)
  } catch {
    throw new Error(`${input.document}: the edit is not a Loro update`)
  }
  try {
    canonical(doc)
  } catch (e) {
    throw new Error(`${input.document}: the edit leaves ${(e as Error).message}`)
  }
  let appended = 0
  let update = ''
  let refs: Embeds = []
  let circle: string | undefined
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const documents = open(tx)
      const loaded = await documents.load({ document: input.document })
      circle = found(loaded, input.document).circle
      judged(op, { generated: generated(loaded.state, input.document) })
      appended = await documents.number('update')
      update = hex(input.update)
      // The draft's embeds as the log will hold them: the document held
      // until this write commits, the updates committed since it was read
      // merged in, so concurrent edits restate in turn, each the whole set.
      refs = embedding(await documents.kinds(), input.document, canonical(await holding(documents, input.document, doc, seen)))
      const { by } = loaded
      const next = evolved(loaded.state, op, deps.actor, by, { document: input.document, receipt: by.receipt, appended, update, refs })
      const wrote = await documents.append(next, loaded)
      return { document: input.document, receipt: by.receipt, digest: wrote?.digest ?? '' }
    },
    // The log keeps the update's bytes, in hex, the coop's text, and its
    // number, so the fold rebuilds it row for row, and the draft's embeds
    // as its Refs, which core's reference index restates; it names the
    // document's circle, read from the document it loads, which the
    // guards read.
    payload: (v) => ({ ...v, appended, update, refs, circle }),
  })
}
