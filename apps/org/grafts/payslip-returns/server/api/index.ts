// The graft's reads and its slice, which the shell mounts: how the part of
// a surplus's work share that divides by pay would divide among the
// members, by what each was paid that year, until it is approved. Its
// parts, by pay and in equal parts, are made by this graft's trigger in
// the write that approves.
import type { Slice } from '@cella/org-db'
import { parts } from '../drivers/pg/parts.ts'

export { parts, type Part } from '../drivers/pg/parts.ts'

export const slice: Slice = {
  name: 'payslip-returns',
  extends: {
    distributions: { item: async (db, distribution) => (await parts(db, [distribution]))[0] },
  },
}
