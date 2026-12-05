import type { Deps } from '@cella/org-db'
import * as handlers from '../handlers/bill.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/bills.ts'
import type { Act, Incoming } from '../../shared/models/bill.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Bills port's pg driver, so
// the shell, a graft and a test call them by name and never see the port
// (architecture.md, "Ports and drivers").

export const recording = (input: Incoming, actor: string) => handlers.recording(input, actor, postgres)
export const approving = (input: Act, actor: string) => handlers.approving(input, actor, postgres)
export const paying = (input: Act) => handlers.paying(input, postgres)

export const record = (input: Incoming, deps: Deps) => handlers.record(input, deps, postgres)
export const approve = (input: Act, deps: Deps) => handlers.approve(input, deps, postgres)
export const pay = (input: Act, deps: Deps) => handlers.pay(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)
