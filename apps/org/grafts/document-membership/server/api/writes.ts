import type { Deps } from '@cella/org-db'
import * as reads from '../handlers/read.ts'
import { postgres } from '../drivers/pg/reading.ts'
import type { Read } from '../../shared/models/reading.ts'

// The graft's write, its handler bound to the Reading port's pg driver,
// so the shell and a test call it by name and never see the port
// (architecture.md, "Ports and drivers"). It takes a list of items and
// answers what applied and what was refused (architecture.md, "Plural
// calls"), each item alone, as its label declares.
export const readVersion = (items: Read[], deps: Deps, o: { atomic?: boolean } = {}) => reads.read(items, deps, postgres, o)
