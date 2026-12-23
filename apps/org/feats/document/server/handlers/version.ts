import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Frontier, Save, Saved } from '../../shared/models/document.ts'
import { evolved, found, generated, hex, judged, loading } from './documents.ts'
import { merged, snapshot } from './loro.ts'
import type { Loaded, Open } from '../ports/index.ts'

const op = 'document:document:version' satisfies keyof typeof actions

// Saves a version: a snapshot of the document at the frontier the saver
// read, or at the merged draft's, with the frontier and its version
// vector. The document is loaded as its saver reads it, a version of one
// not there, or of one they cannot read, refused in the same words, then
// read again on the write's transaction, which no version guards, and a
// version of a generated one refused by `document.handmade`'s rule; in
// its turn on the document the version takes the number after the last,
// so two saves are two versions, and the save is evolved as its event and
// appended. The database computes its canonical JSON and hash from the
// snapshot. Confluent: the append checks no version. The log keeps its
// number, its snapshot, in hex, its frontier and its version vector, the
// coop's text, so the fold rebuilds it row for row, and its hash; it
// names the document's circle, which the guards read.
const saving = (input: Save, actor: string, open: Open): Write<Saved, Loaded> => {
  let kept: { snapshot: string; vv: Record<string, number>; circle: string } | undefined
  return {
    op,
    request: input,
    load: loading(open, input.document),
    state: async (tx) => {
      const documents = open(tx)
      const loaded = await documents.load({ document: input.document })
      const { circle } = found(loaded, input.document)
      judged(op, { generated: generated(loaded.state, input.document) })
      await documents.hold(input.document)
      const n = await documents.next(input.document)
      const doc = await merged(documents, input.document)
      const frontier = (input.frontier ?? doc.frontiers()) as Frontier
      const vv = Object.fromEntries(doc.frontiersToVV(frontier).toJSON())
      kept = { snapshot: hex(snapshot(doc, frontier)), vv, circle }
      const next = evolved(loaded.state, op, actor, await documents.by(), { document: input.document, n, snapshot: kept.snapshot, frontier, vv })
      const wrote = await documents.append(next, loaded)
      return { version: `${input.document}@${n}`, n, hash: wrote?.hash ?? '', frontier }
    },
    payload: (v) => ({ document: input.document, version: v.version, hash: v.hash, n: v.n, frontier: v.frontier, ...kept }),
  }
}

// Saves versions, a call of saves, each standing alone.
export async function version(items: readonly Save[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Saved>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, deps.actor, open)))
}
