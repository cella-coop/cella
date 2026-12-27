import type { Deps } from '@cella/org-db'
import type { Distribute } from '@cella/org-returns/models'
import * as distributes from '../handlers/distribute.ts'
import { postgres } from '../drivers/pg/books.ts'

// The graft's write and its reaction, each handler bound to the Books
// port's pg driver, so the shell and a test call them by name and never
// see the port (architecture/package.md, "Ports and drivers, laid out"). The write takes a
// list of items and answers what applied and what was refused
// (architecture/record-changes.md, "Plural calls"), atomic as the returns feat's label
// declares, and is named as the returns feat's command it replaces.
export const distributeDistribution = (items: Distribute[], deps: Deps, o: { atomic?: boolean } = {}) => distributes.distribute(items, deps, postgres, o)
export const distributed = (request: unknown, deps: Deps) => distributes.distributed(request, deps, postgres)
