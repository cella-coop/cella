import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // the last writer wins; each contact added stands alone, as an
  // import's lines do
  'contact:contact:add': confluent({ power: 'edit-contact', atomic: false }),
  // the last writer wins; whole, unless the caller asks each item alone
  'contact:contact:update': confluent({ power: 'edit-contact', atomic: 'caller' }),
  // the last writer wins; archiving one contact touches no other
  'contact:contact:archive': confluent({ power: 'edit-contact', atomic: false }),
  // erasure wins over every update, whichever arrives first; each
  // erasure is one person's right, and stands alone
  'contact:contact:erase': ordered({ power: 'erase-personal-data', atomic: false }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'contact:body:save': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
