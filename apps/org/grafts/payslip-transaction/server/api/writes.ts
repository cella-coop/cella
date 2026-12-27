import type { Deps } from '@cella/org-db'
import type { Run } from '@cella/org-payslip/models'
import * as posts from '../handlers/post.ts'
import { postgres } from '../drivers/pg/books.ts'

// The graft's writes, each handler bound to the Books port's pg driver,
// so the shell and a test call them by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out"). Each takes a list of items and
// answers what applied and what was refused (architecture/record-changes.md, "Plural
// calls"), atomic as the payslip feat's label declares, and is named as
// the payslip feat's command it replaces.
type Asked = { atomic?: boolean }

export const approveRun = (items: Run[], deps: Deps, o: Asked = {}) => posts.approve(items, deps, postgres, o)
export const payRun = (items: Run[], deps: Deps, o: Asked = {}) => posts.pay(items, deps, postgres, o)
