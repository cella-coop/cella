import type { Deps } from '@cella/org-db'
import * as tables from '../handlers/table.ts'
import { postgres } from '../drivers/pg/tabling.ts'
import type { Table } from '../../shared/models/tabled.ts'

// The graft's write, its handler bound to the Tabling port's pg driver,
// so the shell and a test call it by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out"). It takes a list of items and
// answers what applied and what was refused (architecture/record-changes.md, "Plural
// calls"), named `addItem`, the meeting feat's command it runs.
export const addItem = (items: Table[], deps: Deps, o: { atomic?: boolean } = {}) => tables.table(items, deps, postgres, o)
