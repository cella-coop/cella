// The feat's public writes, POST /api/proposal/<op>, its reads, and its
// slice, which the shell mounts: the proposals, a new one, and on a
// proposal's page its revision, its publishing and withdrawal, and
// another author added.
import { command, type Slice } from '@cella/org-db'
import { add, draft, publish, revise, withdraw } from './writes.ts'
import { circles, listing, page, proposals } from '../drivers/pg/proposal.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'
import { commentActions, inbox, withThreads } from './comments.ts'
import { readers } from '../drivers/pg/comment.ts'

export { add, adopt, draft, postComment, publish, reactToComment, resolveComment, revise, saveBody, withdraw } from './writes.ts'
export { authors, page, proposals, revisions } from '../drivers/pg/proposal.ts'
export { against } from '../drivers/pg/replay.ts'
export * as forms from './forms.ts'

export const slice: Slice = {
  name: 'proposal',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['proposal:proposal:adopt', 'proposal:proposal:withdraw'],
  queries: { ...contract, ...queries },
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
        draft: command('proposal:proposal:draft', (form) => forms.draft(form), draft, forms.drafted),
        revise: command('proposal:proposal:revise', (form, id) => forms.revise(form, id ?? ''), revise, forms.revised),
        publish: command('proposal:proposal:publish', (_, id) => ({ proposal: id ?? '' }), publish, forms.recorded),
        withdraw: command('proposal:proposal:withdraw', (_, id) => ({ proposal: id ?? '' }), withdraw, forms.recorded),
        author: command('proposal:author:add', (form, id) => forms.add(form, id ?? ''), add, forms.added),
      },
    },
  },
  extends: {
    // The mentions waiting on the acting person, in their Inbox.
    inbox,
  },
}
