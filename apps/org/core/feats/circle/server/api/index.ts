// Core's circles, POST /api/circle/<op> once the server exists: the
// circles, their roles and the seats, which a passing motion creates, amends, gives and ends,
// and its part of a founding, the root and its founders' seats; its
// reads, and its slice, which the shell mounts. A mandate's grant and
// revocation, which the motion feat's writes extend, are core's graft
// joining the circles to the register's, circle-policy's.
import { plural, type Slice } from '@cella/org-db'
import { icon, saveView } from './writes.ts'
import { circle, circles, listing, mandate, mandating } from '../drivers/pg/circle.ts'
import * as forms from './forms.ts'

export { assembly, catalogue, circle, circles, kept, lenses, mandate, retired, sitting, spans } from '../drivers/pg/circle.ts'
export { addSeat, amend, amendRole, amending, arrange, arrangeFeature, arranging, create, enable, enableFeature, enabling, found, founding, hideItem, hiding, hold, icon, install, joining, makeRole, parting, remaking, removeSeat, retire, saveView, seatRole, seating, seatingHeld, show, showGroup, showing, unseatRole, unseatingHeld } from './writes.ts'
export { against } from '../drivers/pg/replay.ts'

// Core's slice: every feat builds on core, so any slice may extend its
// collections, the circles and the mandates that link them.
export const slice: Slice = {
  name: 'circle',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: [
    'circle:circle:amend',
    'circle:circle:arrange',
    'circle:circle:create',
    'circle:circle:enable',
    'circle:circle:found',
    'circle:circle:hide-item',
    'circle:circle:install',
    'circle:circle:retire',
    'circle:circle:show',
    'circle:feature:arrange',
    'circle:feature:enable',
    'circle:group:show',
    'circle:item:hide',
    'circle:role:amend',
    'circle:role:make',
    'circle:role:seat',
    'circle:role:unseat',
    'circle:seat:add',
    'circle:seat:remove',
  ],
  core: true,
  collections: {
    circles: {
      list: listing,
      item: circle,
      index: async (db) => (await circles(db)).map((c) => ({ id: c.id, title: c.name, sub: c.purpose })),
      actions: {
        // A cosmetic setting, apart from a circle's name, purpose,
        // procedure and features: at once by a holder of
        // `arrange-features` over it, no motion's fallback drawn.
        icon: plural('circle:circle:icon', (form, id) => forms.icon(form, id ?? ''), icon, forms.iconed),
        // A view of a collection the circle keeps, or publishes to the
        // coop, at once by a holder of `arrange-features` over it.
        view: plural('circle:view:save', (form, id) => forms.view(form, id ?? ''), saveView, forms.viewed),
      },
    },
    mandates: {
      list: mandating,
      item: mandate,
    },
  },
}
