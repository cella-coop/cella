import type { Deps } from '@cella/org-db'
import * as issuer from '../handlers/issue.ts'
import * as sender from '../handlers/send.ts'
import * as payer from '../handlers/payment.ts'
import * as voider from '../handlers/void.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/invoices.ts'
import type { Issue, Payment, Send, Void } from '../../shared/models/invoice.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Invoices port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").

export const issuing = (input: Issue) => issuer.issuing(input, postgres)
export const paying = (input: Payment) => payer.paying(input, postgres)
export const voiding = (input: Void) => voider.voiding(input, postgres)

export const issue = (input: Issue, deps: Deps) => issuer.issue(input, deps, postgres)
export const send = (input: Send, deps: Deps) => sender.send(input, deps, postgres)
export const payment = (input: Payment, deps: Deps) => payer.payment(input, deps, postgres)
export const annul = (input: Void, deps: Deps) => voider.annul(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)
