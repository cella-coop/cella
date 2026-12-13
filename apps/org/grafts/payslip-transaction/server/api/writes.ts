import type { Deps } from '@cella/org-db'
import type { Run } from '@cella/org-payslip/models'
import * as posts from '../handlers/post.ts'
import { postgres } from '../drivers/pg/books.ts'

// The graft's writes, each handler bound to the Books port's pg driver,
// so the shell and a test call them by name and never see the port
// (architecture.md, "Ports and drivers").
export const approve = (input: Run, deps: Deps) => posts.approve(input, deps, postgres)
export const pay = (input: Run, deps: Deps) => posts.pay(input, deps, postgres)
