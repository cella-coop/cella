import type { Db, Deps } from '@cella/org-db'
import * as handlers from '../handlers/index.ts'
import { postgres } from '../drivers/pg/people.ts'
import type { Enrol, Revoke } from '../../shared/models/device.ts'
import type { Enter, Profile } from '../../shared/models/person.ts'

// The feat's writes, each handler bound to the People port's pg driver,
// so the shell, a child and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").

export const profile = (input: Profile, deps: Deps) => handlers.profile(input, deps, postgres)
export const enrol = (input: Enrol, deps: Deps) => handlers.enrol(input, deps, postgres)
export const revoke = (input: Revoke, deps: Deps) => handlers.revoke(input, deps, postgres)
export const entering = (tx: Db, input: Enter) => handlers.entering(tx, input, postgres)
export const enrolling = (tx: Db, input: Enrol) => handlers.enrolling(tx, input, postgres)
export { forget } from '../handlers/index.ts'
