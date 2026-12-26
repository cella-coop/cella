// Core person's public writes, POST /api/person/<op> once the server
// exists, what membership's, employment's and circle-person's writes run in their
// transaction, its part of a founding, which the founding runs in its
// own, its reads, and its slice, which the shell mounts.
export { disclose, enrolDevice, enrolling, entering, forget, found, founding, profile, revokeDevice, revoking } from './writes.ts'
export { devices } from '../drivers/pg/device.ts'
export { people, person } from '../drivers/pg/person.ts'
export { slice } from './slice.ts'
export { against } from '../drivers/pg/replay.ts'
