import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Frontier, Save, Saved } from '../../shared/models/document.ts'
import { merged, snapshot } from './loro.ts'
import type { Open } from '../ports/index.ts'

const op = 'document:document:version' satisfies keyof typeof actions

// Saves a version: a snapshot of the document at the frontier the saver
// read, or at the merged draft's, with the frontier and its version
// vector. The database computes its canonical JSON and hash from the
// snapshot. Confluent: two saves are two versions, numbered next in their
// document under a lock. The log keeps its number, its snapshot, in hex,
// its frontier and its version vector, the coop's text, so the fold
// rebuilds it row for row, and its hash; it names the document's circle,
// read from the version it saves, which the guards read.
export async function version(input: Save, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Saved>> {
  let kept: { snapshot: string; vv: Record<string, number>; circle: string } | undefined
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const documents = open(tx)
      const doc = await merged(documents, input.document)
      const frontier = (input.frontier ?? doc.frontiers()) as Frontier
      const vv = Object.fromEntries(doc.frontiersToVV(frontier).toJSON())
      const saved = await documents.save(input.document, snapshot(doc, frontier), frontier, vv)
      kept = { snapshot: saved.snapshot, vv, circle: saved.circle }
      return { version: saved.id, n: saved.n, hash: saved.hash, frontier }
    },
    payload: (v) => ({ document: input.document, version: v.version, hash: v.hash, n: v.n, frontier: v.frontier, ...kept }),
  })
}
