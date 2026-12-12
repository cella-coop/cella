// The feat's public writes, POST /api/task/<op> once the server exists,
// the write spec and form readers a graft composes, its reads, and its
// slice, which the shell mounts, its bodies handed to core body's session
// and the mentions waiting on a person to their Inbox.
import { action, type Slice } from '@cella/org-db'
import { define, fields, fill, filled } from '@cella/org-field/api'
import { change, complete, create, move, post, react, resolve, save } from './writes.ts'
import { circleOf, listing, page, saved, tasks } from '../drivers/pg/task.ts'
import { mentions, readers } from '../drivers/pg/comment.ts'
import * as forms from './forms.ts'
import { socket } from '../../shared/models/fields.ts'
import { contract } from './contract.ts'

export { change, complete, create, creating, move, post, react, resolve, save } from './writes.ts'
export { task, tasks } from '../drivers/pg/task.ts'
export { comments, mentions } from '../drivers/pg/comment.ts'
export { against } from '../drivers/pg/replay.ts'
export * as forms from './forms.ts'

export const slice: Slice = {
  name: 'task',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['task:task:create'],
  queries: contract,
  collections: {
    tasks: {
      list: listing,
      // The task as its viewer reads it, and only then its custom fields,
      // read behind that read, in the circle it read.
      item: async (db, id) => {
        const t = await page(db, id)
        const circle = t ? await circleOf(db, id) : null
        return t ? { ...t, fields: circle ? await fields(db, `tasks/${id}`, circle) : [] } : null
      },
      readers,
      index: async (db) => (await tasks(db)).map((t) => ({ id: t.id, title: t.title, sub: `${t.id}, ${t.status}` })),
      actions: {
        create: action('task:task:create', (form) => forms.create(form), create),
        move: action('task:task:move', (form, id) => forms.move(form, id ?? ''), move),
        complete: action('task:task:complete', (_, id) => ({ task: id ?? '' }), complete),
        set: action('task:task:set', (form, id) => forms.change(form, id ?? ''), change),
        // A custom field's value on the task, core field's own command
        // through the task's field socket.
        fill: action('field:value:fill', (form, id) => filled(form, `${socket.kind}/${id ?? ''}`), fill),
        // A custom field on its circle's tasks, core field's own command.
        define: action(
          'field:field:define',
          async (form, id, deps) => ({ circle: (await circleOf(deps.db, id ?? '')) ?? '', kind: socket.kind, name: form.get('name').trim(), type: form.get('type') }),
          define,
        ),
        save: action('task:body:save', (form, id) => forms.save(form, id ?? ''), save),
        post: action('task:comment:post', (form, id) => forms.post(form, id ?? ''), post),
        resolve: action('task:comment:resolve', (form) => forms.resolve(form), resolve),
        react: action('task:comment:react', (form) => forms.react(form), react),
      },
      body: { circle: circleOf, saved, save: 'save' },
    },
  },
  extends: {
    // The mentions waiting on the acting person, in their Inbox.
    inbox: { rows: mentions },
  },
}
