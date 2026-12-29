import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): payroll is the coop's
// pay to its members, so a call of several runs stands or falls whole.
export const actions = {
  // fixes a month's payslips from the salaries and the approved time; a
  // month has one run, so a second is refused
  'payslip:run:generate': ordered({ power: 'prepare-payroll', atomic: true }),
  // makes the run's figures final and posts them; once
  'payslip:run:approve': ordered({ power: 'approve-payroll', atomic: true }),
  // money leaves the bank for the run's pay and charges; a run is paid
  // once, so two payments of it cannot both stand
  'payslip:run:pay': ordered({ power: 'pay-payroll', atomic: true }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'payslip:body:save': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
