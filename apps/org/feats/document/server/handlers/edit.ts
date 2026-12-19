import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { canonical, type LoroDoc } from '@cella/org-body/models'
import { actions } from '../../shared/models/commands.ts'
import type { Edit, Edited } from '../../shared/models/document.ts'
import { evolved, found, generated, hex, judged, loading } from './documents.ts'
import { embedding, holding, reading, type Embeds } from './loro.ts'
import type { Loaded, Open } from '../ports/index.ts'

const op = 'document:document:edit' satisfies keyof typeof actions

type Draft = { doc: LoroDoc; seen: string[] }

// The draft an update imports onto, read before the write, or the draft
// the call's update before it on the same document left, forked so each
// write keeps its own: it must import and leave the draft a document of
// blocks, one with a canonical form; bytes that are not, are a fault of
// the caller, thrown rather than logged.
const imported = async (input: Edit, deps: Deps, open: Open, before?: Draft): Promise<Draft> => {
  const { doc, seen } = before ? { doc: before.doc.fork(), seen: before.seen } : await reading(open(deps.db), input.document)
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
  return { doc, seen }
}

// Appends a Loro update to the document's log. Confluent: Loro merges
// concurrent updates in any order, so no guard orders them, and the
// append checks no version. The document is loaded as its reader reads
// it, an edit of one not there, or of one they cannot read, refused in
// the same words, then read again on the write's transaction, which no
// version guards, and an edit of a generated one refused by
// `document.handmade`'s rule; the update's number reserved and the
// draft's embeds read in its turn on the document; the edit evolved as
// its event and appended.
const editing = (input: Edit, read: Draft, actor: string, open: Open): Write<Edited, Loaded> => {
  let appended = 0
  let update = ''
  let refs: Embeds = []
  let circle: string | undefined
  return {
    op,
    request: input,
    load: loading(open, input.document),
    state: async (tx) => {
      const documents = open(tx)
      const loaded = await documents.load({ document: input.document })
      circle = found(loaded, input.document).circle
      judged(op, { generated: generated(loaded.state, input.document) })
      appended = await documents.number('update')
      update = hex(input.update)
      // The draft's embeds as the log will hold them: the document held
      // until this write commits, the updates committed since it was read
      // merged in, the call's items before it among them, so concurrent
      // edits restate in turn, each the whole set.
      refs = embedding(await documents.kinds(), input.document, canonical(await holding(documents, input.document, read.doc, read.seen)))
      const by = await documents.by()
      const next = evolved(loaded.state, op, actor, by, { document: input.document, receipt: by.receipt, appended, update, refs })
      const wrote = await documents.append(next, loaded)
      return { document: input.document, receipt: by.receipt, digest: wrote?.digest ?? '' }
    },
    // The log keeps the update's bytes, in hex, the coop's text, and its
    // number, so the fold rebuilds it row for row, and the draft's embeds
    // as its Refs, which core's reference index restates; it names the
    // document's circle, read from the document it loads, which the
    // guards read.
    payload: (v) => ({ ...v, appended, update, refs, circle }),
  }
}

// Appends updates, a call of edits, whole or not: every update checked
// before the call is signed, in order, each against the draft the one
// before it on its document left.
export async function edit(items: readonly Edit[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Edited>> {
  const writes: Write<Edited, Loaded>[] = []
  const drafts = new Map<string, Draft>()
  for (const i of items) {
    const read = await imported(i, deps, open, drafts.get(i.document))
    drafts.set(i.document, read)
    writes.push(editing(i, read, deps.actor, open))
  }
  return call(deps, op, atomic(actions[op], o.atomic), writes)
}
