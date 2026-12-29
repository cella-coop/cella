import type { Deps } from '@cella/org-db'
import * as minutes from '../handlers/minute.ts'
import { postgres } from '../drivers/pg/minuting.ts'
import type { Minute } from '../../shared/models/minutes.ts'

// The graft's write, its handler bound to the Minuting port's pg driver,
// so the shell and a test call it by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out"). It takes a list of items and
// answers what applied and what was refused (architecture/record-changes.md, "Plural
// calls"), named `minute`, the meeting feat's command it replaces.
export const minute = (items: Minute[], deps: Deps, o: { atomic?: boolean } = {}) => minutes.minute(items, deps, postgres, o)
