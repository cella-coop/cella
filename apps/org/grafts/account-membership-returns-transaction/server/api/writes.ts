import type { Deps } from '@cella/org-db'
import * as employs from '../handlers/employ.ts'
import { postgres } from '../drivers/pg/credits.ts'
import type { Employ } from '../../shared/models/returns.ts'

// The graft's write and reaction, each handler bound to the Credits
// port's pg driver, so the shell and a test call them by name and never
// see the port (architecture/package.md, "Ports and drivers, laid out"). The write takes a
// list of items and answers what applied and what was refused
// (architecture/record-changes.md, "Plural calls"), atomic as the returns feat's label
// declares, and is named by the function its op names.
export const employing = (input: Employ) => employs.employing(input, postgres)
export const employPart = (items: Employ[], deps: Deps, o: { atomic?: boolean } = {}) => employs.employ(items, deps, postgres, o)
export const credited = (request: unknown, deps: Deps) => employs.credited(request, deps, postgres)
