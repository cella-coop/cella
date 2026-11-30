import type { Deps } from '@cella/org-db'
import * as hires from '../handlers/hire.ts'
import * as attaches from '../handlers/attach.ts'
import { postgres } from '../drivers/pg/staff.ts'
import type { Attach, Hire } from '../../shared/models/worker.ts'

// The feat's writes, each handler bound to the Staff port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").

export const hiring = (input: Hire) => hires.hiring(input, postgres)
export const hire = (input: Hire, deps: Deps) => hires.hire(input, deps, postgres)
export const attach = (input: Attach, deps: Deps) => attaches.attach(input, deps, postgres)
