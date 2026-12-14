import type { Deps } from '@cella/org-db'
import type { Distribute } from '@cella/org-returns/models'
import * as distributes from '../handlers/distribute.ts'
import { postgres } from '../drivers/pg/books.ts'

// The graft's write and its reaction, each handler bound to the Books
// port's pg driver, so the shell and a test call them by name and never
// see the port (architecture.md, "Ports and drivers").
export const distribute = (input: Distribute, deps: Deps) => distributes.distribute(input, deps, postgres)
export const distributed = (request: unknown, deps: Deps) => distributes.distributed(request, deps, postgres)
