import type { Deps } from '@cella/org-db'
import { spread as spreading } from '../handlers/spread.ts'
import { postgres } from '../drivers/pg/plans.ts'
import type { Spread } from '../../shared/models/plan.ts'

// The graft's write, its handler bound to the Plans port's pg driver, so
// the shell and a test call it by name and never see the port
// (architecture.md, "Ports and drivers").
export const spread = (input: Spread, deps: Deps) => spreading(input, deps, postgres)
