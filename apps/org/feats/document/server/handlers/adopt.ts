import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Adopt, Adopted } from '../../shared/models/document.ts'
import { evolved, generated, judged, loading } from './documents.ts'
import type { Loaded, Open } from '../ports/index.ts'

const op = 'document:document:adopt' satisfies keyof typeof actions

// Makes a version binding, on the verdict date: the document loaded as
// its reader reads it, with its binding version and the version named, an
// adoption of a document not there, or of one they cannot read, refused
// in the same words; judged by `document.handmade`'s and
// `document.adopts`' rules, so a generated document, or a version it
// does not hold, is refused before anything is written; the adoption's
// number reserved, the adoption evolved as its event, and appended only
// where the binding version is still the one loaded, its version. The log
// commits to the version's hash, the content adopted, and carries the
// adoption's number, which orders two of one write. The guards still
// decide: `document.adopts`, that its base is still the binding version;
// the grafts', that the cited motion asks for this content, closed and
// passed.
const adopting = (input: Adopt, actor: string, open: Open): Write<Adopted, Loaded> => {
  let adoption = 0
  return {
    op,
    request: input,
    load: loading(open, input.document, input.version),
    state: async (tx, _, loaded) => {
      const documents = open(tx)
      const by = await documents.by()
      const held = loaded.state.versions.get(input.version)?.document === input.document
      judged(op, { document: input.document, asked: input.version, generated: generated(loaded.state, input.document), receipt: by.receipt, version: held ? input.version : null })
      adoption = await documents.number('adoption')
      const next = evolved(loaded.state, op, actor, by, { document: input.document, version: input.version, base: input.base, adoption, receipt: by.receipt })
      if (!(await documents.append(next, loaded))) {
        throw refusal(`${input.document} moved on since it was read`)
      }
      return { document: input.document, version: input.version, hash: loaded.hash ?? '', adopted: by.today, receipt: by.receipt }
    },
    payload: (v) => ({ ...v, base: input.base, motion: input.motion, adoption }),
  }
}

// Adopts versions, a call of adoptions, whole or not.
export async function adopt(items: readonly Adopt[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Adopted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => adopting(i, deps.actor, open)))
}
