import type { Deps } from '@cella/org-db'
import * as freezes from '../handlers/freeze.ts'
import { postgres } from '../drivers/pg/holders.ts'

// The graft's reactions, each handler bound to the Holders port's pg
// driver, so the shell and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out").
export const frozen = (request: unknown, deps: Deps) => freezes.frozen(request, deps, postgres)
export const frozenOwn = (request: unknown, deps: Deps) => freezes.frozenOwn(request, deps, postgres)
