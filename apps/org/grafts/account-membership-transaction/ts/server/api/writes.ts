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
// and never see the port (architecture.md, "Ports and drivers").
// `paying`, `subscribing` and `withdrawing` are the writes another
// composes, as a run's payment pays a subscription in.

export const paying = (input: Pay) => pays.paying(input, postgres)
export const subscribing = (input: Subscribe) => subscribes.subscribing(input, postgres)
export const withdrawing = (input: Withdraw, op?: 'account:capital:withdraw' | 'account:own:withdraw') => withdraws.withdrawing(input, postgres, op)

export const draw = (input: Draw, deps: Deps) => draws.draw(input, deps, postgres)
export const pay = (input: Pay, deps: Deps) => pays.pay(input, deps, postgres)
export const repay = (input: Repay, deps: Deps) => repays.repay(input, deps, postgres)
export const subscribe = (input: Subscribe, deps: Deps) => subscribes.subscribe(input, deps, postgres)
export const subscribed = (request: unknown, deps: Deps) => subscribes.subscribed(request, deps, postgres)
export const withdraw = (input: Withdraw, deps: Deps) => withdraws.withdraw(input, deps, postgres)
export const withdrawOwn = (input: { member: string }, deps: Deps) => withdraws.withdrawOwn(input, deps, postgres)
export const withdrawn = (request: unknown, deps: Deps) => withdraws.withdrawn(request, deps, postgres)
export const withdrawnOwn = (request: unknown, deps: Deps) => withdraws.withdrawnOwn(request, deps, postgres)
