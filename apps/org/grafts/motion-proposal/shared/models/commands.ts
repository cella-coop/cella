import { confluent, ordered, type Commands } from '@cella/org-commands'

export const actions = {
  // a fact: a motion weighs a proposal once, until its first stance fixes what it weighs
  'motion-proposal:proposal:consider': confluent({ power: 'propose' }),
  // signed by its member; their latest ballot counts, as a stance does.
  // Needs the power the motion's procedure gives the seats on its roll
  'motion-proposal:ballot:cast': confluent({ power: 'vote' }),
  // a choice policy's values copied as it is adopted; the cited motion
  // carries the rule
  'motion-proposal:choices:adopt': ordered({ decide: 'majority', power: 'adopt-policy' }),
} satisfies Commands
