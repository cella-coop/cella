// The feat's public writes, POST /api/task/<op> once the server exists,
// the write spec and form readers a graft composes, its reads, and its
// slice, which the shell mounts, its bodies handed to core body's session
// and the mentions waiting on a person to their Inbox.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { saved as saves } from '@cella/org-body/models'
import { define, fields, fill, filled, filling } from '@cella/org-field/api'
import { types } from '@cella/org-field/models'
import { complete, create, move, postComment, reactComment, resolveComment, saveBody, set } from './writes.ts'
import { circleOf, listing, page, saved, tasks } from '../drivers/pg/task.ts'
import { mentions, readers } from '../drivers/pg/comment.ts'
import * as forms from './forms.ts'
import { socket } from '../../shared/models/fields.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { readable } from '../drivers/pg/readable.ts'

export { complete, create, creating, move, postComment, reactComment, resolveComment, saveBody, set } from './writes.ts'
export { task, tasks } from '../drivers/pg/task.ts'
export { comments, mentions } from '../drivers/pg/comment.ts'
export { against } from '../drivers/pg/replay.ts'
export * as forms from './forms.ts'

// A custom field defined on a circle's tasks reads its name and its
// type, one of core field's types; a value filled reads core field's
// `filling`, and a body's save core body's `saved`.
const defining = { name: { kind: 'text', required: true }, type: { kind: 'text', required: true, values: types } } as const satisfies FormFields

export const slice: Slice = {
  name: 'task',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['task:task:create'],
  queries: { ...contract, ...queries, readable },
  collections: {
    tasks: {
      list: listing,
      // Its rows' custom fields, core field's engine's, through its field
      // socket.
      fields: socket.kind,
      // The task as its viewer reads it, and its custom fields, which field
      // serves only where it finds the viewer reads the task.
      item: async (db, id) => {
        const t = await page(db, id)
        return t ? { ...t, fields: await fields(db, `tasks/${id}`) } : null
      },
      readers,
      index: async (db) => (await tasks(db)).map((t) => ({ id: t.id, title: t.title, sub: `${t.id}, ${t.status}` })),
      actions: {
        create: plural('task:task:create', (form) => forms.create(form), create, forms.created),
        move: plural('task:task:move', (form, id) => forms.move(form, id ?? ''), move, forms.moved),
        complete: plural('task:task:complete', (_, id) => ({ task: id ?? '' }), complete, forms.recorded),
        set: plural('task:task:set', (form, id) => forms.change(form, id ?? ''), set, forms.changed),
        // A custom field's value on the task, core field's own command
        // through the task's field socket.
        fill: plural('field:value:fill', (form, id) => filled(form, `${socket.kind}/${id ?? ''}`), fill, filling),
        // A custom field on its circle's tasks, core field's own command.
        define: plural(
          'field:field:define',
          async (form, id, deps) => ({ circle: (await circleOf(deps.db, id ?? '')) ?? '', kind: socket.kind, name: form.get('name').trim(), type: form.get('type') }),
          define,
          defining,
        ),
        save: plural('task:body:save', (form, id) => forms.save(form, id ?? ''), saveBody, saves),
        post: plural('task:comment:post', (form, id) => forms.post(form, id ?? ''), postComment, forms.posted),
        resolve: plural('task:comment:resolve', (form) => forms.resolve(form), resolveComment, forms.resolved),
        react: plural('task:comment:react', (form) => forms.react(form), reactComment, forms.reacted),
      },
      body: { circle: circleOf, saved, save: 'save' },
    },
  },
  extends: {
    // The mentions waiting on the acting person, in their Inbox.
    inbox: { rows: mentions },
  },
}
