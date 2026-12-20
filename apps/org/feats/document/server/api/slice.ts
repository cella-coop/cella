import { plural, type Called, type Deps, type FormFields, type Slice } from '@cella/org-db'
import { b64 } from '@cella/org-body/models'
import { comment, create, edit, version } from './writes.ts'
import { document, documents, listing } from '../drivers/pg/document.ts'
import type { Edit, Edited } from '../../shared/models/document.ts'
import { live, publish } from './live.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'

// What each form reads: a new document its title, an edit the editor's
// Loro update in base64, a comment the version it is on, the quote it is
// about, none for the whole document, and its text, and saving a version
// none, its record the document.
const created = { title: { kind: 'text', required: true } } as const satisfies FormFields
const edited = { update: { kind: 'text', required: true } } as const satisfies FormFields
const commented = { version: { kind: 'text', required: true }, quote: { kind: 'text' }, text: { kind: 'text', required: true } } as const satisfies FormFields
const recorded = {} as const satisfies FormFields

// A call of edits, and once it settles, each update it applied relayed
// to everyone with its document open.
async function relayed(items: Edit[], deps: Deps, o: { atomic?: boolean } = {}): Promise<Called<Edited>> {
  const out = await edit(items, deps, o)
  if (out.entry !== null) {
    const applied = items.filter((_, place) => !out.refused.some((r) => r.item === place))
    applied.forEach((input, k) => publish(input.document, out.applied[k].receipt, input.update))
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
  queries: { ...contract, ...queries },
  collections: {
    documents: {
      list: listing,
      item: async (db, id) => (await document(db, [id]))[0] ?? null,
      index: async (db) => (await documents(db)).map((d) => ({ id: d.id, title: d.title, sub: d.adopted ?? 'not adopted' })),
      actions: {
        create: plural('document:document:create', (form) => ({ title: form.get('title') }), create, created),
        edit: plural('document:document:edit', (form, id) => ({ document: id ?? '', update: b64.decode(form.get('update')) }), relayed, edited),
        version: plural('document:document:version', (_, id) => ({ document: id ?? '' }), version, recorded),
        comment: plural(
          'document:document:comment',
          // No quote, or an empty one, comments on the document as a whole.
          (form) => ({ version: form.get('version'), quote: form.get('quote') || null, text: form.get('text') }),
          comment,
          commented,
        ),
      },
      streams: { live },
    },
  },
}
