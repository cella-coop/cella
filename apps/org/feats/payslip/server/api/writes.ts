import type { Db, Deps } from '@cella/org-db'
import * as runs from '../handlers/run.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/payslips.ts'
import type { Run } from '../../shared/models/payslip.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Payslips port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), named by its verb and its entity, the run; each spec is
// one run's write, which a graft wraps.

export const generating = (input: Run) => runs.generating(input, postgres)
export const approving = (input: Run, actor: string) => runs.approving(input, actor, postgres)
export const paying = (input: Run) => runs.paying(input, postgres)
export const timing = (tx: Db, month: string, minutes: { member: string; minutes: number }[]) => runs.timing(tx, month, minutes, postgres)

type Asked = { atomic?: boolean }

export const generateRun = (items: Run[], deps: Deps, o: Asked = {}) => runs.generate(items, deps, postgres, o)
export const approveRun = (items: Run[], deps: Deps, o: Asked = {}) => runs.approve(items, deps, postgres, o)
export const payRun = (items: Run[], deps: Deps, o: Asked = {}) => runs.pay(items, deps, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => saving(items, deps, postgres, o)
