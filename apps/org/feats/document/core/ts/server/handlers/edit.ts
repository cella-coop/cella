import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import { canonical } from '@cella/org-body/models'
import type { actions } from '../../shared/models/actions.ts'
import type { Edit, Edited } from '../../shared/models/document.ts'
import { embedding, holding, reading } from './loro.ts'
import type { Open } from '../ports/index.ts'

const op = 'document:document:edit' satisfies keyof typeof actions

// Appends a Loro update to the document's log. Confluent: Loro merges
// concurrent updates in any order, so no guard orders them. The update must
// import onto the draft and leave it a document of blocks, one with a
// canonical form; bytes that are not, are a fault of the caller, thrown
// rather than logged.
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
  let refs: Awaited<ReturnType<typeof embedding>> = []
  let circle: string | undefined
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const documents = open(tx)
      const put = await documents.append(input.document, deps.actor, input.update)
      appended = Number(put.n)
      update = put.update
      circle = put.circle
      // The draft's embeds as the log will hold them: the document held
      // until this write commits, the updates committed since it was read
      // merged in, so concurrent edits restate in turn, each the whole set.
      refs = await embedding(documents, input.document, canonical(await holding(documents, input.document, doc, seen)))
      return { document: input.document, receipt: Number(put.receipt), digest: put.digest }
    },
    // The log keeps the update's bytes, in hex, the coop's text, and its
    // number, so the fold rebuilds it row for row, and the draft's embeds
    // as its Refs, which core's reference index restates; it names the
    // document's circle, read from the update it appends, which the guards
    // read.
    payload: (v) => ({ ...v, appended, update, refs, circle }),
  })
}
