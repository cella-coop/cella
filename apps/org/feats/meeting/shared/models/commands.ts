import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a fact; a meeting's id is its circle and day, and a taken one is
  // refused; each meeting scheduled stands alone
  'meeting:meeting:schedule': confluent({ power: 'schedule-meeting', atomic: false }),
  // the agenda is registers: an item's place is its own, the last move
  // winning; fixed once the meeting is held; each item alone
  'meeting:item:add': confluent({ power: 'discuss', atomic: false }),
  'meeting:item:move': confluent({ power: 'discuss', atomic: false }),
  'meeting:item:remove': confluent({ power: 'discuss', atomic: false }),
  // held or cancelled, never both: whichever settles first stands, and
  // holding fixes the agenda and who attended; each meeting alone
  'meeting:meeting:hold': ordered({ power: 'keep-minutes', atomic: false }),
  'meeting:meeting:cancel': ordered({ power: 'schedule-meeting', atomic: false }),
  // idempotent: the first day the minutes were begun stands; each
  // meeting alone
  'meeting:meeting:minute': confluent({ power: 'keep-minutes', atomic: false }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it;
  // a call stands or falls whole
  'meeting:body:save': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
