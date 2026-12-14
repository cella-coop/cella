import type { Deps } from '@cella/org-db'
import * as ballots from '../handlers/ballot.ts'
import * as choices from '../handlers/choices.ts'
import * as considers from '../handlers/consider.ts'
import { postgres } from '../drivers/pg/weighing.ts'
import type { Ballot, Choosing } from '../../shared/models/ballot.ts'
import type { Consider } from '../../shared/models/consideration.ts'

// The graft's writes and reactions, each handler bound to the Weighing
// port's pg driver, so the shell and a test call them by name and never
// see the port (architecture.md, "Ports and drivers").
export const cast = (input: Ballot, deps: Deps) => ballots.cast(input, deps, postgres)
export const stanced = (request: unknown, deps: Deps) => ballots.stanced(request, deps, postgres)
export const choose = (input: Choosing, deps: Deps) => choices.choose(input, deps, postgres)
export const adopted = (request: unknown, deps: Deps) => choices.adopted(request, deps, postgres)
export const consider = (input: Consider, deps: Deps) => considers.consider(input, deps, postgres)
export const carried = (request: unknown, deps: Deps) => considers.carried(request, deps, postgres)
