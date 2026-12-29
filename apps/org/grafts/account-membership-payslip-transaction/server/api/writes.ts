import type { Deps } from '@cella/org-db'
import { spread } from '../handlers/spread.ts'
import { postgres } from '../drivers/pg/plans.ts'
import type { Spread } from '../../shared/models/plan.ts'

// The graft's write, its handler bound to the Plans port's pg driver, so
// the shell and a test call it by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out"). It takes a list of items and
// answers what applied and what was refused (architecture/record-changes.md, "Plural
// calls"), atomic as the account feat's label declares, and is named by
// the function its op names.
export const spreadCapital = (items: Spread[], deps: Deps, o: { atomic?: boolean } = {}) => spread(items, deps, postgres, o)
