// The feat's public writes, POST /api/meeting/<op> once the server exists,
// its reads, the form readers a graft reads the same forms with, and its
// slice, which the shell mounts.
import { plural, type Slice } from '@cella/org-db'
import { addItem, cancel, hold, minute, moveItem, removeItem, schedule } from './writes.ts'
import { listing, meeting, meetings, offered } from '../drivers/pg/meeting.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { readable } from '../drivers/pg/readable.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'

export { addItem, adding, cancel, hold, minute, minuting, moveItem, removeItem, saveBody, schedule } from './writes.ts'
export { agenda, meeting, meetings, offered } from '../drivers/pg/meeting.ts'
export * as forms from './forms.ts'
export { against } from '../drivers/pg/replay.ts'

export const slice: Slice = {
  name: 'meeting',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['meeting:item:add', 'meeting:item:move', 'meeting:item:remove', 'meeting:meeting:minute'],
  queries: { ...contract, ...queries, readable },
  collections: {
    meetings: {
      list: listing,
      about: offered,
      item: withBody(async (db, id) => (await meeting(db, [id]))[0] ?? null),
      index: async (db) => (await meetings(db)).map((m) => ({ id: m.id, title: m.title, sub: `${m.circle}, ${m.at.slice(0, 10)}` })),
      body: bodyMount,
      actions: {
        ...bodyActions,
        schedule: plural('meeting:meeting:schedule', (form) => forms.schedule(form), schedule, forms.scheduled),
        item: plural('meeting:item:add', (form, id) => forms.add(form, id ?? ''), addItem, forms.added),
        move: plural('meeting:item:move', (form, id) => forms.move(form, id ?? ''), moveItem, forms.moved),
        remove: plural('meeting:item:remove', (form, id) => forms.remove(form, id ?? ''), removeItem, forms.removed),
        hold: plural('meeting:meeting:hold', (_, id) => ({ meeting: id ?? '' }), hold, forms.recorded),
        cancel: plural('meeting:meeting:cancel', (_, id) => ({ meeting: id ?? '' }), cancel, forms.recorded),
        minute: plural('meeting:meeting:minute', (_, id) => ({ meeting: id ?? '' }), minute, forms.recorded),
      },
    },
  },
}
export * as circles from './circles.ts'
