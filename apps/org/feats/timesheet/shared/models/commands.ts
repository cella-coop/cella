import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): every log, correction
// and submission is the member's own and confluent, so each item of a
// call stands alone; a call of approvals is approved whole, unless the
// caller asks each month alone.
export const actions = {
  // entries add up in any order; the member's own, into a period not yet
  // approved
  'timesheet:entry:log': confluent({ power: 'log-time', atomic: false }),
  // lowers the member's own entry, to none where none was worked, in a
  // period not yet approved: two corrections leave the lower in any order
  'timesheet:entry:correct': confluent({ power: 'log-time', atomic: false }),
  // a flag the member sets on their own period; submitting again changes
  // nothing
  'timesheet:period:submit': confluent({ power: 'log-time', atomic: false }),
  // closes the period to new entries: ordered against the logs, it fixes
  // which entries were approved; never one's own; whole, unless the
  // caller asks each month alone
  'timesheet:period:approve': ordered({ power: 'approve-time', atomic: 'caller' }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'timesheet:body:save': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
