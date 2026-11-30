import { confluent, type Actions } from '@cella/org-actions'

export const actions = {
  // a fact: each define adds a field of its own id, and two commute
  'field:field:define': confluent({ power: 'arrange-features' }),
} satisfies Actions
