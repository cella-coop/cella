import type { Db, Deps } from '@cella/org-db'
import * as handlers from '../handlers/index.ts'
import { postgres } from '../drivers/pg/people.ts'
import type { Enrol, Revoke } from '../../shared/models/device.ts'
import type { Disclose, Enter, Forget, Found, Profile } from '../../shared/models/person.ts'

// The feat's writes, each handler bound to the People port's pg driver,
// so the shell, a child and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Every command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), by the name tools/calls.mjs gives its op.

type Asked = { atomic?: boolean }

export const profile = (items: Profile[], deps: Deps, o: Asked = {}) => handlers.profile(items, deps, postgres, o)
export const enrolDevice = (items: Enrol[], deps: Deps, o: Asked = {}) => handlers.enrolDevice(items, deps, postgres, o)
export const revokeDevice = (items: Revoke[], deps: Deps, o: Asked = {}) => handlers.revokeDevice(items, deps, postgres, o)
export const entering = (tx: Db, input: Enter) => handlers.entering(tx, input, postgres)
export const enrolling = (tx: Db, input: Enrol) => handlers.enrolling(tx, input, postgres)
export const revoking = (tx: Db, input: { address: string; key: string }) => handlers.revoking(tx, input, postgres)
export const forget = (items: Forget[], deps: Deps, o: Asked = {}) => handlers.forget(items, deps, postgres, o)
export const disclose = (items: Disclose[], deps: Deps, o: Asked = {}) => handlers.disclose(items, deps, postgres, o)
export const found = (items: Found[], deps: Deps, o: Asked = {}) => handlers.found(items, deps, postgres, o)
// Person's part of a founding, whose state and payload the founding's
// write runs inside its own.
export const founding = (input: Found) => handlers.founding(input, postgres)
