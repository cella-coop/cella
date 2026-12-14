import type { Deps } from '@cella/org-db'
import * as receipts from '../handlers/receipt.ts'
import { postgres } from '../drivers/pg/receipts.ts'
import type { Attach, Claim } from '../../shared/models/receipt.ts'

// The graft's writes, each handler bound to the Receipts port's pg
// driver, so the shell and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").
export const capture = (input: Claim, deps: Deps) => receipts.capture(input, deps, postgres)
export const attach = (input: Attach, deps: Deps) => receipts.attach(input, deps, postgres)
