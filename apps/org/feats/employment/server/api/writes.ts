import type { Deps } from '@cella/org-db'
import * as hires from '../handlers/hire.ts'
import { postgres } from '../drivers/pg/staff.ts'
import type { Hire } from '../../shared/models/worker.ts'

// The feat's writes, each handler bound to the Staff port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers"). `hireWorker` takes a list of
// items and answers what applied and what was refused (architecture.md,
// "Plural calls"), each item alone, as its label declares; `hiring` is
// one item's write.

type Asked = { atomic?: boolean }

export const hiring = (input: Hire) => hires.hiring(input, postgres)
export const hireWorker = (items: Hire[], deps: Deps, o: Asked = {}) => hires.hire(items, deps, postgres, o)
