import type { Deps } from '@cella/org-db'
import * as draws from '../handlers/draw.ts'
import * as pays from '../handlers/pay.ts'
import * as repays from '../handlers/repay.ts'
import * as subscribes from '../handlers/subscribe.ts'
import * as withdraws from '../handlers/withdraw.ts'
import { postgres } from '../drivers/pg/holdings.ts'
import type { Draw } from '../../shared/models/draw.ts'
import type { Pay, Repay, Subscribe, Withdraw } from '../../shared/models/capital.ts'

// The graft's writes and reactions, each handler bound to the Holdings
// port's pg driver, so the shell, a graft and a test call them by name
// and never see the port (architecture/package.md, "Ports and drivers, laid out").
// `paying`, `subscribing`, `withdrawing` and `withdrawingOwn` are the
// writes another composes, one item each, as a run's payment pays a
// subscription in.
// Each command takes a list of items and answers what applied and what
// was refused (architecture/record-changes.md, "Plural calls"), atomic as the account
// feat's label declares, and is named by the function its op names.
type Asked = { atomic?: boolean }

export const paying = (input: Pay) => pays.paying(input, postgres)
export const subscribing = (input: Subscribe) => subscribes.subscribing(input, postgres)
export const withdrawing = (input: Withdraw) => withdraws.withdrawing(input, postgres)
export const withdrawingOwn = (input: { member: string }) => withdraws.withdrawingOwn(input, postgres)

export const draw = (items: Draw[], deps: Deps, o: Asked = {}) => draws.draw(items, deps, postgres, o)
export const payCapital = (items: Pay[], deps: Deps, o: Asked = {}) => pays.pay(items, deps, postgres, o)
export const repayCapital = (items: Repay[], deps: Deps, o: Asked = {}) => repays.repay(items, deps, postgres, o)
export const subscribeCapital = (items: Subscribe[], deps: Deps, o: Asked = {}) => subscribes.subscribe(items, deps, postgres, o)
export const withdrawCapital = (items: Withdraw[], deps: Deps, o: Asked = {}) => withdraws.withdraw(items, deps, postgres, o)
export const withdrawOwn = (items: { member: string }[], deps: Deps, o: Asked = {}) => withdraws.withdrawOwn(items, deps, postgres, o)
export const subscribed = (request: unknown, deps: Deps) => subscribes.subscribed(request, deps, postgres)
export const withdrawn = (request: unknown, deps: Deps) => withdraws.withdrawn(request, deps, postgres)
export const withdrawnOwn = (request: unknown, deps: Deps) => withdraws.withdrawnOwn(request, deps, postgres)
