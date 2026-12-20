// The feat's public writes, POST /api/project/<op> once the server exists,
// its reads, the form readers a graft reads the same forms with, and its
// slice, which the shell mounts, with projects imported from a spreadsheet.
import { plural, type Slice } from '@cella/org-db'
import { addMilestone, archive, budget, completeMilestone, create, icon } from './writes.ts'
import { item, listing, offered, projects } from '../drivers/pg/project.ts'
import { readers } from '../drivers/pg/comment.ts'
import * as forms from './forms.ts'
import { projects as imported } from './imports.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { readable } from '../drivers/pg/readable.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'
import { commentActions, inbox, withThreads } from './comments.ts'

export { addMilestone, archive, budget, completeMilestone, create, icon, postComment, reactComment, resolveComment, saveBody } from './writes.ts'
export { slug } from '../handlers/project.ts'
export { named as project, offered, projects } from '../drivers/pg/project.ts'
export { against } from '../drivers/pg/replay.ts'
export * as forms from './forms.ts'

export const slice: Slice = {
  name: 'project',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['project:project:budget'],
  queries: { ...contract, ...queries, readable },
  imports: { projects: imported },
  collections: {
    projects: {
      list: listing,
      about: offered,
      item: withThreads(withBody(item)),
      readers,
      index: async (db) => (await projects(db)).map((p) => ({ id: p.id, title: p.title, sub: p.circle ?? undefined })),
      body: bodyMount,
      actions: {
        ...commentActions,
        ...bodyActions,
        create: plural('project:project:create', (form) => forms.create(form), create, forms.created),
        milestone: plural('project:milestone:add', (form, id) => forms.add(form, id ?? ''), addMilestone, forms.added),
        complete: plural('project:milestone:complete', (form, id) => forms.complete(form, id ?? ''), completeMilestone, forms.completed),
        budget: plural('project:project:budget', (form, id) => forms.budget(form, id ?? ''), budget, forms.budgeted),
        archive: plural('project:project:archive', (_, id) => ({ project: id ?? '' }), archive, forms.recorded),
        icon: plural('project:project:icon', (form, id) => forms.icon(form, id ?? ''), icon, forms.iconed),
      },
    },
  },
  extends: {
    // The mentions waiting on the acting person, in their Inbox.
    inbox,
  },
}
