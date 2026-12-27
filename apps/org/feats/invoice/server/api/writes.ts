import type { Deps } from '@cella/org-db'
import * as issuer from '../handlers/issue.ts'
import * as sender from '../handlers/send.ts'
import * as deliverer from '../handlers/deliver.ts'
import * as payer from '../handlers/payment.ts'
import * as voider from '../handlers/void.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/invoices.ts'
import { cdtfa } from '../drivers/cdtfa/rates.ts'
import type { AccessPoint, Services } from '../ports/index.ts'
import type { Deliver, Issue, Payment, Send, Void } from '../../shared/models/invoice.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Invoices port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares, and refused before it is
// signed where its caller asks otherwise; each spec is one item's write,
// which a graft wraps.

// The rate services the build serves, by the names the coop's data gives
// them, made at each issue so a stand-in named by the environment serves
// a suite (index.md, "Sales tax").
const served = (): Services => ({ cdtfa: cdtfa() })

// The Peppol access point the build delivers through: none yet, so a
// send naming a receiver is refused saying so; an access point of
// cella's own is its own stream's (index.md, "Delivery").
const access: AccessPoint | null = null

export const issuing = (input: Issue) => issuer.issuing(input, postgres, served())
export const paying = (input: Payment) => payer.paying(input, postgres)
export const voiding = (input: Void) => voider.voiding(input, postgres)

type Asked = { atomic?: boolean }

export const issue = (items: Issue[], deps: Deps, o: Asked = {}) => issuer.issue(items, deps, postgres, o, served())
export const send = (items: Send[], deps: Deps, o: Asked = {}) => sender.send(items, deps, postgres, o, access)
export const deliver = (items: Deliver[], deps: Deps, o: Asked = {}) => deliverer.deliver(items, deps, postgres, o, access)
export const payment = (items: Payment[], deps: Deps, o: Asked = {}) => payer.payment(items, deps, postgres, o)
export const annul = (items: Void[], deps: Deps, o: Asked = {}) => voider.annul(items, deps, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => saving(items, deps, postgres, o)
