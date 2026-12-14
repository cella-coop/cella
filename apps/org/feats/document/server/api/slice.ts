import { action, type Deps, type Slice } from '@cella/org-db'
import { b64 } from '@cella/org-body/models'
import { comment, create, edit, version } from './writes.ts'
import { document, documents, listing } from '../drivers/pg/document.ts'
import type { Edit } from '../../shared/models/document.ts'
import { live, publish } from './live.ts'
import { contract } from './contract.ts'

// An edit, and once it settles, its update relayed to everyone with the
// document open.
async function relayed(input: Edit, deps: Deps) {
  const out = await edit(input, deps)
  if (out.state === 'settled') {
    publish(input.document, out.value.receipt, input.update)
  }
  return out
}

// The feat's server side as the shell mounts it: the documents, a new
// one, an edit as the editor posts it (a Loro update, in base64), saving
// a version, a comment on one, and the live stream of a document's edits.
export const slice: Slice = {
  name: 'document',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['document:document:adopt', 'document:document:create', 'document:document:generate'],
  queries: contract,
  collections: {
    documents: {
      list: listing,
      item: document,
      index: async (db) => (await documents(db)).map((d) => ({ id: d.id, title: d.title, sub: d.adopted ?? 'not adopted' })),
      actions: {
        create: action('document:document:create', (form) => ({ title: form.get('title') }), create),
        edit: action('document:document:edit', (form, id) => ({ document: id ?? '', update: b64.decode(form.get('update')) }), relayed),
        version: action('document:document:version', (_, id) => ({ document: id ?? '' }), version),
        comment: action(
          'document:document:comment',
          // No quote, or an empty one, comments on the document as a whole.
          (form) => ({ version: form.get('version'), quote: form.get('quote') || null, text: form.get('text') }),
          comment,
        ),
      },
      streams: { live },
    },
  },
}
