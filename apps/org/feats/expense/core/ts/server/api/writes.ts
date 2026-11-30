import type { Deps } from '@cella/org-db'
import * as handlers from '../handlers/expense.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/expenses.ts'
import type { Act, Capture } from '../../shared/models/expense.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Expenses port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").

export const capturing = (input: Capture) => handlers.capturing(input, postgres)
export const approving = (input: Act, actor: string) => handlers.approving(input, actor, postgres)
export const reimbursing = (input: Act) => handlers.reimbursing(input, postgres)

export const capture = (input: Capture, deps: Deps) => handlers.capture(input, deps, postgres)
export const submit = (input: Act, deps: Deps) => handlers.submit(input, deps, postgres)
export const approve = (input: Act, deps: Deps) => handlers.approve(input, deps, postgres)
export const refuse = (input: Act, deps: Deps) => handlers.refuse(input, deps, postgres)
export const reimburse = (input: Act, deps: Deps) => handlers.reimburse(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)
