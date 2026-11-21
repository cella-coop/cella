import { confluent, type Actions } from '@cella/org-actions'

export const actions = {
  // a fact: a motion weighs a proposal once, until its first stance fixes what it weighs
  'motion-proposal:proposal:consider': confluent({ power: 'propose' }),
} satisfies Actions
