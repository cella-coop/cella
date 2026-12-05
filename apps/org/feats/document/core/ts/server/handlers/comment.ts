import type { Outcome } from '@cella/org-actions'
import { personal, write, type Deps } from '@cella/org-db'
import { anchor, createDoc } from '@cella/org-body/models'
import type { actions } from '../../shared/models/actions.ts'
import type { Comment, Commented } from '../../shared/models/document.ts'
import type { Open } from '../ports/index.ts'

const op = 'document:document:comment' satisfies keyof typeof actions

// Comments on a version: on the document as a whole when it quotes
// nothing, else on the text it quotes, anchored by Loro cursors at the
// quote's ends when one block of the version holds it. Confluent;
// `document.quotes` still refuses a quote the version does not hold. Its
// text is its author's words: the log commits to it and the vault keeps
// it; the quote, the version's own text, and the anchor the log keeps as
// they are.
export async function comment(input: Comment, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Commented>> {
  const quote = input.quote || null
  let where = null
  if (quote) {
    const snapshot = await open(deps.db).snapshot(input.version)
    if (snapshot) {
      const doc = createDoc()
      doc.import(snapshot)
      where = anchor(doc, quote)
    }
  }
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const comment = await open(tx).comment(input.version, deps.actor, quote, where, input.text)
      return { comment, version: input.version }
    },
    payload: (v) => ({
      ...v,
      quote,
      anchor: where,
      text: personal('document.comment.text', deps.actor, input.text),
    }),
  })
}
