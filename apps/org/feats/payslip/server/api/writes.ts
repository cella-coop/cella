import type { Db, Deps } from '@cella/org-db'
import * as runs from '../handlers/run.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/payslips.ts'
import type { Run } from '../../shared/models/payslip.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Payslips port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").

export const generating = (input: Run) => runs.generating(input, postgres)
export const approving = (input: Run, actor: string) => runs.approving(input, actor, postgres)
export const paying = (input: Run) => runs.paying(input, postgres)
export const timing = (tx: Db, month: string, minutes: { member: string; minutes: number }[]) => runs.timing(tx, month, minutes, postgres)

export const generate = (input: Run, deps: Deps) => runs.generate(input, deps, postgres)
export const approve = (input: Run, deps: Deps) => runs.approve(input, deps, postgres)
export const pay = (input: Run, deps: Deps) => runs.pay(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)
