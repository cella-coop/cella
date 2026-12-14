import type { Deps } from '@cella/org-db'
import * as generates from '../handlers/generate.ts'
import { postgres } from '../drivers/pg/generating.ts'

// The graft's reaction, its handler bound to the Generating port's pg
// driver, so the shell and a test call it by name and never see the port
// (architecture.md, "Ports and drivers").
export const changed = (request: unknown, deps: Deps) => generates.changed(request, deps, postgres)
