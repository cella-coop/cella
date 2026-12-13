import type { Deps } from '@cella/org-db'
import type { Open } from '@cella/org-account/models'
import type { Entry } from '@cella/org-transaction/models'
import { carry as carrying } from '../handlers/carry.ts'
import { postgres } from '../drivers/pg/entries.ts'

// The graft's write, its handler bound to the Entries port's pg driver,
// so the import and a test call it by name and never see the port
// (architecture.md, "Ports and drivers").
export const carry = (entry: Entry, accounts: Open[], deps: Deps) => carrying(entry, accounts, deps, postgres)
