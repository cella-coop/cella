import type { Db, Deps } from '@cella/org-db'
import * as admission from '../handlers/admit.ts'
import * as lifecycle from '../handlers/lifecycle.ts'
import * as credit from '../handlers/credit.ts'
import * as erasure from '../handlers/erase.ts'
import * as foundation from '../handlers/found.ts'
import { postgres } from '../drivers/pg/members.ts'
import type { Accept, Admit, Apply, End, Erase, Found, Invite, Link, Withdraw } from '../../shared/models/member.ts'

// The feat's writes, each handler bound to the Members port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares, named by its verb and its
// entity, `member`; each of the writes the grafts run is one item's, in
// their own write.

type Asked = { atomic?: boolean }

export const admitting = (tx: Db, input: Admit) => admission.admitting(tx, input, postgres)
export const crediting = (tx: Db, member: string, shares: number) => credit.crediting(tx, member, shares, postgres)
export const inviting = (input: Invite) => lifecycle.inviting(input, postgres)
export const applying = (input: Apply) => lifecycle.applying(input, postgres)

export const inviteMember = (items: Invite[], deps: Deps, o: Asked = {}) => lifecycle.invite(items, deps, postgres, o)
export const linkMember = (items: Link[], deps: Deps, o: Asked = {}) => lifecycle.link(items, deps, postgres, o)
export const applyMember = (items: Apply[], deps: Deps, o: Asked = {}) => lifecycle.apply(items, deps, postgres, o)
export const acceptMember = (items: Accept[], deps: Deps, o: Asked = {}) => lifecycle.accept(items, deps, postgres, o)
export const admitMember = (items: Admit[], deps: Deps, o: Asked = {}) => admission.admit(items, deps, postgres, o)
export const suspendMember = (items: End[], deps: Deps, o: Asked = {}) => lifecycle.suspend(items, deps, postgres, o)
export const reinstateMember = (items: End[], deps: Deps, o: Asked = {}) => lifecycle.reinstate(items, deps, postgres, o)
export const excludeMember = (items: End[], deps: Deps, o: Asked = {}) => lifecycle.exclude(items, deps, postgres, o)
export const withdrawMember = (items: Withdraw[], deps: Deps, o: Asked = {}) => lifecycle.withdraw(items, deps, postgres, o)
export const eraseMember = (items: Erase[], deps: Deps, o: Asked = {}) => erasure.erase(items, deps, o)
export const foundMember = (items: Found[], deps: Deps, o: Asked = {}) => foundation.found(items, deps, postgres, o)
// Membership's part of a founding, whose state and payload the founding's
// write runs inside its own.
export const founding = (input: Found) => foundation.founding(input, postgres)
