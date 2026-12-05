import type { Db, Deps } from '@cella/org-db'
import * as admission from '../handlers/admit.ts'
import * as lifecycle from '../handlers/lifecycle.ts'
import * as credit from '../handlers/credit.ts'
import { postgres } from '../drivers/pg/members.ts'
import type { Accept, Admit, Apply, End, Invite, Link, Withdraw } from '../../shared/models/member.ts'

export { erase } from '../handlers/erase.ts'

// The feat's writes, each handler bound to the Members port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").

export const admitting = (tx: Db, input: Admit) => admission.admitting(tx, input, postgres)
export const crediting = (tx: Db, member: string, shares: number) => credit.crediting(tx, member, shares, postgres)
export const inviting = (input: Invite) => lifecycle.inviting(input, postgres)
export const applying = (input: Apply) => lifecycle.applying(input, postgres)

export const admit = (input: Admit, deps: Deps) => admission.admit(input, deps, postgres)
export const invite = (input: Invite, deps: Deps) => lifecycle.invite(input, deps, postgres)
export const link = (input: Link, deps: Deps) => lifecycle.link(input, deps, postgres)
export const accept = (input: Accept, deps: Deps) => lifecycle.accept(input, deps, postgres)
export const suspend = (input: End, deps: Deps) => lifecycle.suspend(input, deps, postgres)
export const reinstate = (input: End, deps: Deps) => lifecycle.reinstate(input, deps, postgres)
export const exclude = (input: End, deps: Deps) => lifecycle.exclude(input, deps, postgres)
export const withdraw = (input: Withdraw, deps: Deps) => lifecycle.withdraw(input, deps, postgres)
