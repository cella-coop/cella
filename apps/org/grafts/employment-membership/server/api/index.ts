// The graft's write, POST /api/employment-membership/<op> once the server exists,
// its reads, its reaction and its slice, which the shell mounts.
import type { Deps, Slice } from '@cella/org-db'
import * as opens from '../handlers/open.ts'
import { postgres } from '../drivers/pg/candidacy.ts'
import { path, stages } from '../drivers/pg/path.ts'
import type { Open } from '../../shared/models/path.ts'

export { path, stages } from '../drivers/pg/path.ts'
export { against } from '../drivers/pg/replay.ts'

// The graft's write and its reaction, each handler bound to the
// Candidacies port's pg driver, so the shell, a graft and a test call
// them by name and never see the port (architecture/package.md, "Ports and
// drivers, laid out"). The write takes a list of items and answers what applied
// and what was refused (architecture/record-changes.md, "Plural calls"), each item
// alone, as its label declares.
export const openCandidacy = (items: Open[], deps: Deps, o: { atomic?: boolean } = {}) => opens.open(items, deps, postgres, o)
export const opened = (request: unknown, deps: Deps) => opens.opened(request, deps, postgres)

// Each person's stage on their way to membership; on their page, the
// path they took; and, once an employee applies, their candidacy, opened
// by the write that follows the application.
export const slice: Slice = {
  name: 'employment-membership',
  extends: {
    people: {
      list: stages,
      item: async (db, address) => (await path(db, [address]))[0],
    },
  },
  on: {
    'membership:member:apply': opened,
  },
}
