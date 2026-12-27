import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a fact; two hires of one worker cannot both stand, whichever comes
  // first, and hires of two commute; each worker's hire stands alone
  'employment:worker:hire': confluent({ power: 'hire-worker', atomic: false }),
  // contends with the time logged and the pay run on the days after the
  // last, as approving a month does with its entries; each worker's
  // leaving stands alone
  'employment:worker:end': ordered({ power: 'hire-worker', atomic: false }),
} satisfies Commands
