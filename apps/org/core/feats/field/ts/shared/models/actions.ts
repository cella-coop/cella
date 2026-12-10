import { confluent, type Actions } from '@cella/org-actions'

export const actions = {
  // a fact: each define adds a field of its own id, and two commute
  'field:field:define': confluent({ power: 'arrange-features' }),
  // a field's value on a record is a register: the last writer wins. It
  // needs the power the record's own feat names in its field socket, over
  // the record's circle (architecture.md, "Custom fields").
  'field:value:fill': confluent({ check: 'host' }),
} satisfies Actions
