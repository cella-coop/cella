import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { anchor, createDoc } from '@cella/org-body/models'
import { actions } from '../../shared/models/actions.ts'
import type { Comment, Commented } from '../../shared/models/document.ts'
import { evolved } from './documents.ts'
import type { Open } from '../ports/index.ts'

const op = 'document:document:comment' satisfies keyof typeof actions

// A comment's text stands as the commitment the notary makes as it
// settles; evolve reads only that it is there.
const pending = { $commit: '' }

// Where a comment's quote is in its version: anchored by Loro cursors at
// the quote's ends when one block of the version holds it, read before
// the write; none for a comment on the version as a whole.
const anchoring = async (input: Comment, deps: Deps, open: Open) => {
  const quote = input.quote || null
  if (!quote) {
    return null
  }
  const snapshot = await open(deps.db).snapshot(input.version)
  if (!snapshot) {
    return null
  }
  const doc = createDoc()
  doc.import(snapshot)
  return anchor(doc, quote)
}

// Comments on a version: on the document as a whole when it quotes
// nothing, else on the text it quotes, anchored where it was read. The
// version is loaded, a comment on one not there refused, the comment's
// number reserved, and the comment evolved as its event and appended.
// Confluent: the append checks no version; `document.quotes` still
// refuses a quote the version does not hold. Its text is its author's
// words: the log commits to it and the vault keeps it; the quote, the
// version's own text, and the anchor the log keeps as they are. The
// payload names the version's circle, read from it, which the guards
// read.
const commenting = (input: Comment, where: Awaited<ReturnType<typeof anchoring>>, actor: string, open: Open): Write<Commented> => {
  const quote = input.quote || null
  let circle: string | undefined
  return {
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
      const next = evolved(loaded.state, op, actor, loaded.by, { comment: id, version: input.version, quote, anchor: where, text: pending })
      await documents.append(next, loaded, input.text)
      return { comment: id, version: input.version }
    },
    payload: (v) => ({
      ...v,
      circle,
      quote,
      anchor: where,
      text: personal('document.comment.text', actor, input.text),
    }),
  }
}

// Comments on versions, a call of comments, each standing alone: every
// quote anchored before the call is signed.
export async function comment(items: readonly Comment[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Commented>> {
  const writes: Write<Commented>[] = []
  for (const i of items) {
    writes.push(commenting(i, await anchoring(i, deps, open), deps.actor, open))
  }
  return call(deps, op, atomic(actions[op], o.atomic), writes)
}
