import type { Deps } from '@cella/org-db'
import type { Issue, Payment, Void } from '@cella/org-invoice/models'
import * as posts from '../handlers/post.ts'
import { postgres } from '../drivers/pg/books.ts'

// The graft's writes, each handler bound to the Books port's pg driver,
// so the shell, the import and a test call them by name and never see
// the port (architecture/package.md, "Ports and drivers, laid out"). Each takes a list of
// items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as the invoice feat's label declares.
type Asked = { atomic?: boolean }

export const issue = (items: Issue[], deps: Deps, o: Asked = {}) => posts.issue(items, deps, postgres, o)
export const payment = (items: Payment[], deps: Deps, o: Asked = {}) => posts.payment(items, deps, postgres, o)
export const annul = (items: Void[], deps: Deps, o: Asked = {}) => posts.annul(items, deps, postgres, o)
