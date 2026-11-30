import { confluent, type Actions } from '@cella/org-actions'

export const actions = {
  // a fact; two hires of one worker cannot both stand, whichever comes
  // first, and hires of two commute
  'employment:worker:hire': confluent({ power: 'hire-worker' }),
  // a fact, a record attached once; two attached commute
  'employment:worker:attach': confluent({ power: 'hire-worker' }),
} satisfies Actions
