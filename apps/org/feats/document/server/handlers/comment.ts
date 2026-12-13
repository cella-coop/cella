import type { Outcome } from '@cella/org-actions'
import { personal, refusal, write, type Deps } from '@cella/org-db'
import { anchor, createDoc } from '@cella/org-body/models'
import type { actions } from '../../shared/models/actions.ts'
import type { Comment, Commented } from '../../shared/models/document.ts'
import { evolved } from './documents.ts'
import type { Open } from '../ports/index.ts'

const op = 'document:document:comment' satisfies keyof typeof actions

// A comment's text stands as the commitment the notary makes as it
// settles; evolve reads only that it is there.
const pending = { $commit: '' }

// Comments on a version: on the document as a whole when it quotes
// nothing, else on the text it quotes, anchored by Loro cursors at the
// quote's ends when one block of the version holds it. The version is
// loaded, a comment on one not there refused, the comment's number
// reserved, and the comment evolved as its event and appended.
// Confluent: the append checks no version; `document.quotes` still
// refuses a quote the version does not hold. Its text is its author's
// words: the log commits to it and the vault keeps it; the quote, the
// version's own text, and the anchor the log keeps as they are. The
// payload names the version's circle, read from it, which the guards
// read.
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
  let circle: string | undefined
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const documents = open(tx)
      const loaded = await documents.load({ version: input.version })
      const v = loaded.state.versions.get(input.version)
      if (!v) {
        throw refusal(`no version ${input.version}`)
      }
      circle = v.circle
      const id = await documents.number('comment')
      const next = evolved(loaded.state, op, deps.actor, loaded.by, { comment: id, version: input.version, quote, anchor: where, text: pending })
      await documents.append(next, loaded, input.text)
      return { comment: id, version: input.version }
    },
    payload: (v) => ({
      ...v,
      circle,
      quote,
      anchor: where,
      text: personal('document.comment.text', deps.actor, input.text),
    }),
  })
}
