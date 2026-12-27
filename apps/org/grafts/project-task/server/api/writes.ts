import type { Deps } from '@cella/org-db'
import * as handlers from '../handlers/file.ts'
import { postgres } from '../drivers/pg/filings.ts'
import type { File } from '../../shared/models/commands.ts'

// The graft's writes, each handler bound to the Filings port's pg driver,
// so the shell, a graft, an import and a test call them by name and never
// see the port (architecture/package.md, "Ports and drivers, laid out"). Its filing takes a
// list of items and answers what applied and what was refused
// (architecture/record-changes.md, "Plural calls"), each item alone, as its label
// declares; a task made in a project is task's creation, one at a time.

export const fileTask = (items: File[], deps: Deps, o: { atomic?: boolean } = {}) => handlers.file(items, deps, postgres, o)
export const within = (input: handlers.Within, deps: Deps) => handlers.within(input, deps, postgres)
