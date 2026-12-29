import type { Deps } from '@cella/org-db'
import * as terms from '../handlers/terms.ts'
import { postgres } from '../drivers/pg/policies.ts'

// The graft's reaction, its handler bound to the Policies port's pg
// driver, so the shell and a test call it by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out").
export const adopted = (request: unknown, deps: Deps) => terms.adopted(request, deps, postgres)
