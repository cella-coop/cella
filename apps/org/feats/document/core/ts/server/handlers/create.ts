import type { Outcome } from '@cella/org-actions'
import { write, type Deps, type Write } from '@cella/org-db'
import { canonical, createDoc, edits } from '@cella/org-body/models'
import type { actions } from '../../shared/models/actions.ts'
import type { Create, Created } from '../../shared/models/document.ts'
import { embedding } from './loro.ts'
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
// its title's slug, a taken one refused, and its draft's first update,
// its opening blocks, if it has any, as its author's edit. A graft that
// keeps a document for something of its own, as a meeting's minutes,
// runs this in its own write, and folds it by `document.fold_creating`.
// Its entry carries the document's title and circle, and the opening
// update's number and bytes, in hex: the coop's text, which the fold
// rebuilds row for row; and its opening blocks' embeds as its Refs, which
// core's reference index restates. A graft running it in its own write
// carries them as its own entry's `refs`.
export const creating = (input: Create, author: string, open: Open): Write<Created> => {
  let made: { title: string; circle: string; appended: number | null; update: string | null; refs?: Awaited<ReturnType<typeof embedding>> } | undefined
  return {
    op,
    request: input,
    state: async (tx) => {
      const documents = open(tx)
      const id = input.id ?? slug(input.title)
      if (!id) {
        throw new Error(`“${input.title}” names no document`)
      }
      if (await documents.taken(id)) {
        throw new Error(`a document ${id} exists already`)
      }
      const circle = await documents.start(id, input.title, input.circle ?? null)
      made = { title: input.title, circle, appended: null, update: null }
      if (!input.blocks?.length) {
        return { document: id, receipt: null, digest: null }
      }
      const doc = createDoc()
      edits.paste(doc, undefined, 0, input.blocks)
      doc.commit()
      const canon = canonical(doc)
      const appended = await documents.append(id, author, doc.export({ mode: 'update' }))
      made = { ...made, appended: Number(appended.n), update: appended.update, refs: await embedding(documents, id, canon) }
      return { document: id, receipt: Number(appended.receipt), digest: appended.digest }
    },
    payload: (v) => ({ ...v, ...made }),
  }
}

export async function create(input: Create, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Created>> {
  return write(deps, creating(input, deps.actor, open))
}
