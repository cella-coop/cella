import type { Deps } from '@cella/org-db'
import type { Close, Propose } from '@cella/org-motion/models'
import * as applies from '../handlers/apply.ts'
import * as carries from '../handlers/carried.ts'
import * as closes from '../handlers/close.ts'
import * as founds from '../handlers/found.ts'
import * as proposes from '../handlers/propose.ts'
import * as puts from '../handlers/put.ts'
import { postgres } from '../drivers/pg/motions.ts'
import type { Applying, Asking } from '../../shared/models/asking.ts'
import type { Founding } from '../../shared/models/founding.ts'

// The graft's writes and reaction, each handler bound to the Motions
// port's pg driver, so the shell and a test call them by name and never
// see the port (architecture/package.md, "Ports and drivers, laid out"). The founding, the
// graft's own command, takes a list of items and answers what applied and
// what was refused (architecture/record-changes.md, "Plural calls"), all or nothing, as
// its label declares.
export const apply = (input: Applying, deps: Deps) => applies.apply(input, deps, postgres)
export const carried = (motion: string, deps: Deps) => carries.carried(motion, deps, postgres)
export const close = (input: Close, deps: Deps) => closes.close(input, deps, postgres)
export const foundScope = (items: Founding[], deps: Deps, o: { atomic?: boolean } = {}) => founds.found(items, deps, postgres, o)
export const propose = (input: Propose, deps: Deps) => proposes.propose(input, deps, postgres)
export const put = (input: Asking, deps: Deps) => puts.put(input, deps, postgres)
