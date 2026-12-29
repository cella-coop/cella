import type { Deps } from '@cella/org-db'
import * as handlers from '../handlers/mandate.ts'
import { enrol, unenrol } from '../handlers/device.ts'
import { add } from '../handlers/agent.ts'
import * as support from '../handlers/support.ts'
import { postgres } from '../drivers/pg/mandates.ts'
import { postgres as supports } from '../drivers/pg/supports.ts'
import { postgres as operators } from '../drivers/pg/operators.ts'
import type { Add, Enrol, Grant, Kept, Support, Unenrol, Unsupport } from '../../shared/models/commands.ts'

// The graft's writes, each handler bound to its port's pg
// driver, so the shell and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each takes a list of items
// and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), each item alone, as its label declares.
type Asked = { atomic?: boolean }

// An agent brought in by whoever would answer for its operator.
export const addAgent = (items: Add[], deps: Deps, o: Asked = {}) => add(items, deps, operators, o)

export const grantMandate = (items: Grant[], deps: Deps, o: Asked = {}) => handlers.grant(items, deps, postgres, o)
export const renewMandate = (items: Kept[], deps: Deps, o: Asked = {}) => handlers.renew(items, deps, postgres, o)
export const revokeMandate = (items: Kept[], deps: Deps, o: Asked = {}) => handlers.revoke(items, deps, postgres, o)
export const enrolDevice = (items: Enrol[], deps: Deps, o: Asked = {}) => enrol(items, deps, postgres, o)
export const unenrolDevice = (items: Unenrol[], deps: Deps, o: Asked = {}) => unenrol(items, deps, postgres, o)

// The support mandate's grant and end, each by the motion it cites, which
// membership-motion's close carries out.
export const grantSupport = (items: Support[], deps: Deps, o: Asked = {}) => support.grant(items, deps, supports, o)
export const endSupport = (items: Unsupport[], deps: Deps, o: Asked = {}) => support.end(items, deps, supports, o)
