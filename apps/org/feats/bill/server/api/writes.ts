import type { Deps } from '@cella/org-db'
import * as handlers from '../handlers/bill.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/bills.ts'
import type { Act, Incoming } from '../../shared/models/bill.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Bills port's pg driver, so
// the shell, a graft and a test call them by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out"). Each command takes a list of
// items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares, and refused before it is
// signed where its caller asks otherwise; each spec is one item's write,
// which a graft wraps.

export const recording = (input: Incoming) => handlers.recording(input, postgres)
export const approving = (input: Act) => handlers.approving(input, postgres)
export const paying = (input: Act) => handlers.paying(input, postgres)

type Asked = { atomic?: boolean }

export const record = (items: Incoming[], deps: Deps, o: Asked = {}) => handlers.record(items, deps, postgres, o)
export const approve = (items: Act[], deps: Deps, o: Asked = {}) => handlers.approve(items, deps, postgres, o)
export const pay = (items: Act[], deps: Deps, o: Asked = {}) => handlers.pay(items, deps, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => saving(items, deps, postgres, o)
