import type { Deps } from '@cella/org-db'
import { link } from '../handlers/link.ts'
import { postgres } from '../drivers/pg/commissions.ts'
import type { Link } from '../../shared/models/commands.ts'

// The graft's write, its handler bound to the Commissions port's pg
// driver, so the shell and a test call it by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out"). It takes a list of items and
// answers what applied and what was refused (architecture/record-changes.md, "Plural
// calls"), each item alone, as its label declares.
export const linkProject = (items: Link[], deps: Deps, o: { atomic?: boolean } = {}) => link(items, deps, postgres, o)
