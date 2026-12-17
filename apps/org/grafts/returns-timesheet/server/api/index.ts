// The graft's reads and its slice, which the shell mounts: how the part of
// a surplus's work share that divides by time worked would divide among
// the members, by the minutes approved that year, until it is approved.
// Its parts are made by this graft's trigger in the write that approves.
import type { Slice } from '@cella/org-db'
import { parts } from '../drivers/pg/parts.ts'

export { parts, type Part } from '../drivers/pg/parts.ts'

export const slice: Slice = {
  name: 'returns-timesheet',
  extends: {
    distributions: { item: async (db, distribution) => (await parts(db, [distribution]))[0] },
  },
}
