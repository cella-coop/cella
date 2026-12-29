import type { Deps } from '@cella/org-db'
import * as receipts from '../handlers/receipt.ts'
import { postgres } from '../drivers/pg/receipts.ts'
import type { Attach, Claim } from '../../shared/models/receipt.ts'

// The graft's writes, each handler bound to the Receipts port's pg
// driver, so the shell and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each takes a list of
// items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), each item alone, as its label declares.
export const capture = (items: Claim[], deps: Deps, o: { atomic?: boolean } = {}) => receipts.capture(items, deps, postgres, o)
export const attachExpense = (items: Attach[], deps: Deps, o: { atomic?: boolean } = {}) => receipts.attach(items, deps, postgres, o)
