import type { Deps } from '@cella/org-db'
import type { Act } from '@cella/org-expense/models'
import * as posts from '../handlers/post.ts'
import { postgres } from '../drivers/pg/books.ts'

// The graft's writes, each handler bound to the Books port's pg driver,
// so the shell and a test call them by name and never see the port
// (architecture.md, "Ports and drivers").
export const approve = (input: Act, deps: Deps) => posts.approve(input, deps, postgres)
export const reimburse = (input: Act, deps: Deps) => posts.reimburse(input, deps, postgres)
