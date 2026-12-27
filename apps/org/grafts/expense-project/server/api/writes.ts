import type { Deps } from '@cella/org-db'
import { rebill } from '../handlers/rebill.ts'
import { postgres } from '../drivers/pg/rebills.ts'
import type { Rebill } from '../../shared/models/rebill.ts'

// The graft's write, its handler bound to the Rebills port's pg driver,
// so the shell and a test call it by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out"). It takes a list of items and
// answers what applied and what was refused (architecture/record-changes.md, "Plural
// calls"), each item alone, as its label declares.
export const rebillExpense = (items: Rebill[], deps: Deps, o: { atomic?: boolean } = {}) => rebill(items, deps, postgres, o)
