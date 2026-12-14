import type { Deps } from '@cella/org-db'
import { rebill as rebilling } from '../handlers/rebill.ts'
import { postgres } from '../drivers/pg/rebills.ts'
import type { Rebill } from '../../shared/models/rebill.ts'

// The graft's write, its handler bound to the Rebills port's pg driver,
// so the shell and a test call it by name and never see the port
// (architecture.md, "Ports and drivers").
export const rebill = (input: Rebill, deps: Deps) => rebilling(input, deps, postgres)
