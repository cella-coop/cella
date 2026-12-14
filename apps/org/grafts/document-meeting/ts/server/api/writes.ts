import type { Deps } from '@cella/org-db'
import * as minutes from '../handlers/minute.ts'
import { postgres } from '../drivers/pg/minuting.ts'
import type { Minute } from '../../shared/models/minutes.ts'

// The graft's write, its handler bound to the Minuting port's pg driver,
// so the shell and a test call it by name and never see the port
// (architecture.md, "Ports and drivers").
export const minute = (input: Minute, deps: Deps) => minutes.minute(input, deps, postgres)
