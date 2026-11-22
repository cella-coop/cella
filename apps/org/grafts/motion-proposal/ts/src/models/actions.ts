import { confluent, type Actions } from '@cella/org-actions'

export const actions = {
  // a fact: a motion weighs a proposal once, until its first stance fixes what it weighs
  'motion-proposal:proposal:consider': confluent({ power: 'propose' }),
  // signed by its member; their latest ballot counts, as a stance does.
  // Needs the power the motion's procedure gives the seats on its roll
  'motion-proposal:ballot:cast': confluent({ power: 'vote' }),
} satisfies Actions
