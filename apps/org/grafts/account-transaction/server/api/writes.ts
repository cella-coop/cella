import type { Deps } from '@cella/org-db'
import { carry } from '../handlers/carry.ts'
import { postgres } from '../drivers/pg/entries.ts'
import type { Carryover } from '../../shared/models/commands.ts'

// The graft's write, its handler bound to the Entries port's pg driver,
// so the import and a test call it by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out"). It takes a list of items and
// answers what applied and what was refused (architecture/record-changes.md, "Plural
// calls"), each item alone, as its label declares.
export const carryEntry = (items: Carryover[], deps: Deps, o: { atomic?: boolean } = {}) => carry(items, deps, postgres, o)
