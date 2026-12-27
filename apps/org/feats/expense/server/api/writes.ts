import type { Deps } from '@cella/org-db'
import * as handlers from '../handlers/expense.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/expenses.ts'
import type { Act, Capture, Update } from '../../shared/models/expense.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Expenses port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares, or as its caller asks
// where the label leaves it to them, and refused before it is signed
// where they ask it of one that does not; each spec is one item's write,
// which a graft wraps.

export const capturing = (input: Capture) => handlers.capturing(input, postgres)
export const approving = (input: Act) => handlers.approving(input, postgres)
export const reimbursing = (input: Act) => handlers.reimbursing(input, postgres)

type Asked = { atomic?: boolean }

export const capture = (items: Capture[], deps: Deps, o: Asked = {}) => handlers.capture(items, deps, postgres, o)
export const update = (items: Update[], deps: Deps, o: Asked = {}) => handlers.update(items, deps, postgres, o)
export const submit = (items: Act[], deps: Deps, o: Asked = {}) => handlers.submit(items, deps, postgres, o)
export const approve = (items: Act[], deps: Deps, o: Asked = {}) => handlers.approve(items, deps, postgres, o)
export const refuse = (items: Act[], deps: Deps, o: Asked = {}) => handlers.refuse(items, deps, postgres, o)
export const reimburse = (items: Act[], deps: Deps, o: Asked = {}) => handlers.reimburse(items, deps, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => saving(items, deps, postgres, o)
