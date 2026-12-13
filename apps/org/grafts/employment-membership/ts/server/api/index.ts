// The graft's write, POST /api/employment-membership/<op> once the server exists,
// its reads, its reaction and its slice, which the shell mounts.
import type { Deps, Slice } from '@cella/org-db'
import * as opens from '../handlers/open.ts'
import { postgres } from '../drivers/pg/candidacy.ts'
import { path, stages } from '../drivers/pg/path.ts'
import type { Open } from '../../shared/models/path.ts'

export { path, stages } from '../drivers/pg/path.ts'

// The graft's write and its reaction, each handler bound to the
// Candidacies port's pg driver, so the shell, a graft and a test call
// them by name and never see the port (architecture.md, "Ports and
// drivers").
export const open = (input: Open, deps: Deps) => opens.open(input, deps, postgres)
export const opened = (request: unknown, deps: Deps) => opens.opened(request, deps, postgres)

// Each person's stage on their way to membership; on their page, the
// path they took; and, once an employee applies, their candidacy, opened
// by the write that follows the application.
export const slice: Slice = {
  name: 'employment-membership',
  extends: {
    people: {
      list: stages,
      item: (db, address) => path(db, address),
    },
  },
  on: {
    'membership:member:apply': opened,
  },
}
