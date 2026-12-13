import type { Deps } from '@cella/org-db'
import type { Issue, Payment, Void } from '@cella/org-invoice/models'
import * as posts from '../handlers/post.ts'
import { postgres } from '../drivers/pg/books.ts'

// The graft's writes, each handler bound to the Books port's pg driver,
// so the shell, the import and a test call them by name and never see
// the port (architecture.md, "Ports and drivers").
export const issue = (input: Issue, deps: Deps) => posts.issue(input, deps, postgres)
export const payment = (input: Payment, deps: Deps) => posts.payment(input, deps, postgres)
export const annul = (input: Void, deps: Deps) => posts.annul(input, deps, postgres)
