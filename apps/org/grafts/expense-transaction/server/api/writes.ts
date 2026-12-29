import type { Deps } from '@cella/org-db'
import type { Act } from '@cella/org-expense/models'
import * as posts from '../handlers/post.ts'
import { postgres } from '../drivers/pg/books.ts'

// The graft's writes, each handler bound to the Books port's pg driver,
// so the shell and a test call them by name and never see the port
// (architecture/package.md, "Ports and drivers, laid out"). Each takes a list of items and
// answers what applied and what was refused (architecture/record-changes.md, "Plural
// calls"), atomic as the expense feat's label declares.
type Asked = { atomic?: boolean }

export const approve = (items: Act[], deps: Deps, o: Asked = {}) => posts.approve(items, deps, postgres, o)
export const reimburse = (items: Act[], deps: Deps, o: Asked = {}) => posts.reimburse(items, deps, postgres, o)
