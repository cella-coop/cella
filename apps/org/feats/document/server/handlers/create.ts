import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { canonical, createDoc, edits } from '@cella/org-body/models'
import { actions } from '../../shared/models/actions.ts'
import type { Create, Created } from '../../shared/models/document.ts'
import { evolved, hex } from './documents.ts'
import { embedding, type Embeds } from './loro.ts'
import type { Open } from '../ports/index.ts'

const op = 'document:document:create' satisfies keyof typeof actions

// A document's id from its title: lower case, unaccented, words joined by
// hyphens.
export const slug = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)

// Starts a document in the circle it names, or the root's, by its id or
// its title's slug, and its draft's first update, its opening blocks, if
// it has any, as its author's edit: the id claimed, a taken one refused,
// and the update's number reserved; the creation read as the event its
// entry will be and the document evolved by it; then appended. A graft
// that keeps a document for something of its own, as a meeting's
// minutes, runs this in its own write, and folds it by
// `document.fold_creating`. Its entry carries the document's title and
// circle, and the opening update's number and bytes, in hex: the coop's
// text, which the fold rebuilds row for row; and its opening blocks'
// embeds as its Refs, which core's reference index restates. A graft
// running it in its own write carries them as its own entry's `refs`.
export const creating = (input: Create, author: string, open: Open): Write<Created> => {
  let made: { title: string; circle: string; appended: number | null; update: string | null; refs?: Embeds } | undefined
  return {
    op,
    request: input,
    state: async (tx) => {
      const documents = open(tx)
      const id = input.id ?? slug(input.title)
      if (!id) {
        throw new Error(`“${input.title}” names no document`)
      }
      const { state, circle, by } = await documents.claim(id, input.circle ?? null)
      if (state.documents.has(id)) {
        throw refusal(`a document ${id} exists already`)
      }
      made = { title: input.title, circle, appended: null, update: null }
      if (input.blocks?.length) {
        const doc = createDoc()
        edits.paste(doc, undefined, 0, input.blocks)
        doc.commit()
        made = {
          ...made,
          appended: await documents.number('update'),
          update: hex(doc.export({ mode: 'update' })),
          refs: embedding(await documents.kinds(), id, canonical(doc)),
        }
      }
      const loaded = { state, adopted: null, hash: null, by }
      const next = evolved(state, op, author, by, { document: id, receipt: by.receipt, ...made })
      const wrote = await documents.append(next, loaded)
      if (!wrote) {
        throw refusal(`${id} moved on since it was read`)
      }
      return { document: id, receipt: made.update === null ? null : by.receipt, digest: wrote.digest }
    },
    payload: (v) => ({ ...v, ...made }),
  }
}

// Starts documents, a call of creations, each standing alone.
export async function create(items: readonly Create[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Created>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => creating(i, deps.actor, open)))
}
