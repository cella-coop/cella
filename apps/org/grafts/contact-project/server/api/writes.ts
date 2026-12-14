import type { Deps } from '@cella/org-db'
import { link as linking } from '../handlers/link.ts'
import { postgres } from '../drivers/pg/commissions.ts'
import type { Link } from '../../shared/models/actions.ts'

// The graft's write, its handler bound to the Commissions port's pg driver, so
// the shell and a test call it by name and never see the port
// (architecture.md, "Ports and drivers").
export const link = (input: Link, deps: Deps) => linking(input, deps, postgres)
