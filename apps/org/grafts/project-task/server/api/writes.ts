import type { Deps } from '@cella/org-db'
import * as handlers from '../handlers/file.ts'
import { postgres } from '../drivers/pg/filings.ts'
import type { File } from '../../shared/models/actions.ts'

// The graft's writes, each handler bound to the Filings port's pg driver,
// so the shell, a graft, an import and a test call them by name and never
// see the port (architecture.md, "Ports and drivers").

export const file = (input: File, deps: Deps) => handlers.file(input, deps, postgres)
export const within = (input: handlers.Within, deps: Deps) => handlers.within(input, deps, postgres)
