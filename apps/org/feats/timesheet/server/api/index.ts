// The feat's public writes, POST /api/timesheet/<op> once the server
// exists, the write spec and form readers a graft composes, its reads,
// and its slice, which the shell mounts.
import { plural, today, type Slice } from '@cella/org-db'
import { approvePeriod, correctEntry, logEntry, submitPeriod } from './writes.ts'
import { entries, item, months } from '../drivers/pg/timesheet.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'

export { approvePeriod, correctEntry, correcting, logEntry, logging, saveBody, submitPeriod, submitting } from './writes.ts'
export { entries, entry, months, sheet, sheets } from '../drivers/pg/timesheet.ts'
export { against } from '../drivers/pg/replay.ts'
export * as forms from './forms.ts'

// The entries, logging one as the acting member, and on an entry's page
// correcting it, and submitting or approving its member's month; on
// core's people, a person's months, submitting their own and approving
// someone else's, which its `hoursFor` plug draws.
export const slice: Slice = {
  name: 'timesheet',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['timesheet:entry:log', 'timesheet:period:approve', 'timesheet:period:submit'],
  queries: { ...contract, ...queries },
  collections: {
    timesheets: {
      list: entries,
      // The day a new entry is for unless the member says otherwise.
      about: async (db) => ({ today: await today(db) }),
      item: withBody(item),
      body: bodyMount,
      actions: {
        ...bodyActions,
        log: plural('timesheet:entry:log', (form, _, deps) => forms.log(form, deps.actor), logEntry, forms.logged),
        correct: plural('timesheet:entry:correct', (form, id) => forms.correct(form, id), correctEntry, forms.corrected),
        submit: plural('timesheet:period:submit', (_, id, deps) => forms.period(deps.db, id), submitPeriod, forms.recorded),
        approve: plural('timesheet:period:approve', (_, id, deps) => forms.period(deps.db, id), approvePeriod, forms.recorded),
      },
    },
  },
  extends: {
    people: {
      item: months,
      actions: {
        submit: plural('timesheet:period:submit', (form, id) => forms.month(form, id), submitPeriod, forms.months),
        approve: plural('timesheet:period:approve', (form, id) => forms.month(form, id), approvePeriod, forms.months),
      },
    },
  },
}
