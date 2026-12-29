import type { Deps } from '@cella/org-db'
import * as hires from '../handlers/hire.ts'
import * as ends from '../handlers/end.ts'
import { postgres } from '../drivers/pg/staff.ts'
import type { End, Hire } from '../../shared/models/worker.ts'

// The feat's writes, each handler bound to the Staff port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). `hireWorker` and
// `endWorker` take a list of items and answer what applied and what was
// refused (architecture/record-changes.md, "Plural calls"), each item alone, as its
// label declares; `hiring` and `ending` are one item's write.

type Asked = { atomic?: boolean }

export const hiring = (input: Hire) => hires.hiring(input, postgres)
export const hireWorker = (items: Hire[], deps: Deps, o: Asked = {}) => hires.hire(items, deps, postgres, o)
export const ending = (input: End) => ends.ending(input, postgres)
export const endWorker = (items: End[], deps: Deps, o: Asked = {}) => ends.end(items, deps, postgres, o)
