import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): each field defined
// is its own; the values a caller sets at once are its choice.
export const actions = {
  // a fact: each define adds a field of its own id, and two commute
  'field:field:define': confluent({ power: 'arrange-features', atomic: false }),
  // a field's value on a record is a register: the last writer wins. It
  // needs the power the record's own feat names in its field socket, over
  // the record's circle (architecture/plugins.md, "Custom fields").
  'field:value:fill': confluent({ check: 'host', atomic: 'caller' }),
} satisfies Commands
