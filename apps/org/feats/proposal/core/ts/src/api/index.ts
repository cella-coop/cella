// The feat's public writes, POST /api/proposal/<op>, its reads, and its
// slice, which the shell mounts: the proposals, a new one, and on a
// proposal's page its revision, its publishing and withdrawal, and
// another author added.
import { action, type Slice } from '@cella/org-db'
import { add, draft, publish, revise, withdraw } from '../handlers/index.ts'
import { circles, listing, page, proposals } from '../drivers/proposal.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'
import { commentActions, inbox, withThreads } from './comments.ts'
import { readers } from '../drivers/comment.ts'

export { add, adopt, draft, publish, revise, withdraw } from '../handlers/index.ts'
export { authors, page, proposals, revisions } from '../drivers/proposal.ts'
export { against } from '../drivers/replay.ts'
export * as forms from './forms.ts'
export { saveBody } from '../handlers/body.ts'
export { postComment, reactToComment, resolveComment } from '../handlers/comment.ts'

export const slice: Slice = {
  name: 'proposal',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['proposal:proposal:adopt', 'proposal:proposal:withdraw'],
  queries: contract,
  collections: {
    proposals: {
      list: listing,
      about: async (db) => ({ circles: await circles(db) }),
      item: withThreads(withBody(page)),
      index: async (db) => (await proposals(db)).map((p) => ({ id: p.id, title: p.title, sub: `${p.id}, ${p.state}` })),
      body: bodyMount,
      readers,
      actions: {
        ...commentActions,
        ...bodyActions,
        draft: action('proposal:proposal:draft', (form) => forms.draft(form), draft),
        revise: action('proposal:proposal:revise', (form, id) => forms.revise(form, id ?? ''), revise),
        publish: action('proposal:proposal:publish', (_, id) => ({ proposal: id ?? '' }), publish),
        withdraw: action('proposal:proposal:withdraw', (_, id) => ({ proposal: id ?? '' }), withdraw),
        author: action('proposal:author:add', (form, id) => forms.add(form, id ?? ''), add),
      },
    },
  },
  extends: {
    // The mentions waiting on the acting person, in their Inbox.
    inbox,
  },
}
