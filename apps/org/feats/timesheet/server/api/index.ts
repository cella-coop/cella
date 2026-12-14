// The feat's public writes, POST /api/timesheet/<op> once the server
// exists, the write spec and form readers a graft composes, its reads,
// and its slice, which the shell mounts.
import { action, today, type Slice } from '@cella/org-db'
import { approve, correct, log, submit } from './writes.ts'
import { entries, entry, months } from '../drivers/pg/timesheet.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'

export { approve, correct, correcting, log, logging, saveBody, submit, submitting } from './writes.ts'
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
  queries: contract,
  collections: {
    timesheets: {
      list: entries,
      // The day a new entry is for unless the member says otherwise.
      about: async (db) => ({ today: await today(db) }),
      item: withBody(entry),
      body: bodyMount,
      actions: {
        ...bodyActions,
        log: action('timesheet:entry:log', (form, _, deps) => forms.log(form, deps.actor), log),
        correct: action('timesheet:entry:correct', (form, id) => forms.correct(form, id), correct),
        submit: action('timesheet:period:submit', (_, id, deps) => forms.period(deps.db, id), submit),
        approve: action('timesheet:period:approve', (_, id, deps) => forms.period(deps.db, id), approve),
      },
    },
  },
  extends: {
    people: {
      item: months,
      actions: {
        submit: action('timesheet:period:submit', (form, id) => forms.month(form, id), submit),
        approve: action('timesheet:period:approve', (form, id) => forms.month(form, id), approve),
      },
    },
  },
}
