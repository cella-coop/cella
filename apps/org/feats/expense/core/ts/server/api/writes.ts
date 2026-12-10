import type { Deps } from '@cella/org-db'
import * as handlers from '../handlers/expense.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/expenses.ts'
import type { Act, Capture } from '../../shared/models/expense.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Expenses port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers"). Each command takes a list
// of items and answers what applied and what was refused (architecture.md,
// "Plural calls"); each spec is one item's write, which a graft wraps.

export const capturing = (input: Capture) => handlers.capturing(input, postgres)
export const approving = (input: Act) => handlers.approving(input, postgres)
export const reimbursing = (input: Act) => handlers.reimbursing(input, postgres)

export const capture = (items: Capture[], deps: Deps) => handlers.capture(items, deps, postgres)
export const submit = (items: Act[], deps: Deps) => handlers.submit(items, deps, postgres)
export const approve = (items: Act[], deps: Deps) => handlers.approve(items, deps, postgres)
export const refuse = (items: Act[], deps: Deps, o: { atomic?: boolean } = {}) => handlers.refuse(items, deps, postgres, o)
export const reimburse = (items: Act[], deps: Deps) => handlers.reimburse(items, deps, postgres)
export const saveBody = (items: BodySave[], deps: Deps) => saving(items, deps, postgres)
