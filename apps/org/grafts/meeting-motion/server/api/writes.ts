import type { Deps } from '@cella/org-db'
import * as tables from '../handlers/table.ts'
import { postgres } from '../drivers/pg/tabling.ts'
import type { Table } from '../../shared/models/tabled.ts'

// The graft's write, its handler bound to the Tabling port's pg driver,
// so the shell and a test call it by name and never see the port
// (architecture.md, "Ports and drivers").
export const table = (input: Table, deps: Deps) => tables.table(input, deps, postgres)
