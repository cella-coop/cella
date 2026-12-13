import type { Deps } from '@cella/org-db'
import * as reads from '../handlers/read.ts'
import { postgres } from '../drivers/pg/reading.ts'
import type { Read } from '../../shared/models/reading.ts'

// The graft's write, its handler bound to the Reading port's pg driver,
// so the shell and a test call it by name and never see the port
// (architecture.md, "Ports and drivers").
export const read = (input: Read, deps: Deps) => reads.read(input, deps, postgres)
