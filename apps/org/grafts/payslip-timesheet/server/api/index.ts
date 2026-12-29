// The graft's write and its slice, which the shell mounts: preparing a
// month's run from the members' approved time replaces the payslip feat's
// own. The hours show on each payslip, which the feat holds.
import { plural, type Deps, type Slice } from '@cella/org-db'
import { ran, run } from '@cella/org-payslip/api'
import type { Run } from '@cella/org-payslip/models'
import * as generates from '../handlers/generate.ts'
import { postgres } from '../drivers/pg/hours.ts'

export { against } from '../drivers/pg/replay.ts'

// The graft's write, its handler bound to the Hours port's pg driver, so
// the shell and a test call it by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out"). It takes a list of runs and
// answers what applied and what was refused (architecture/record-changes.md, "Plural
// calls"), named as the payslip feat's command it replaces.
export const generateRun = (items: Run[], deps: Deps, o: { atomic?: boolean } = {}) => generates.generate(items, deps, postgres, o)

export const slice: Slice = {
  name: 'payslip-timesheet',
  extends: {
    payslips: {
      actions: {
        generate: plural('payslip:run:generate', (form, id) => run(form, id), generateRun, ran),
      },
    },
  },
}
