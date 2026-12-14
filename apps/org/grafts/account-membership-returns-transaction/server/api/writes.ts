import type { Deps } from '@cella/org-db'
import * as employs from '../handlers/employ.ts'
import { postgres } from '../drivers/pg/credits.ts'
import type { Employ } from '../../shared/models/returns.ts'

// The graft's write and reaction, each handler bound to the Credits
// port's pg driver, so the shell and a test call them by name and never
// see the port (architecture.md, "Ports and drivers").
export const employing = (input: Employ) => employs.employing(input, postgres)
export const employ = (input: Employ, deps: Deps) => employs.employ(input, deps, postgres)
export const credited = (request: unknown, deps: Deps) => employs.credited(request, deps, postgres)
