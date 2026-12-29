// The graft's writes, POST /api/membership-project/<op> once the server
// exists, its reads, and its slice, which the shell mounts.
import { minor, plural, type Deps, type FormFields, type Slice } from '@cella/org-db'
import * as places from '../handlers/place.ts'
import * as shares from '../handlers/share.ts'
import { postgres } from '../drivers/pg/places.ts'
import { held, pot, shared } from '../drivers/pg/share.ts'
import type { Place, Share } from '../../shared/models/commands.ts'
import { contract } from './contract.ts'

export { held, pot, shared } from '../drivers/pg/share.ts'
export { against } from '../drivers/pg/replay.ts'

// The graft's writes, each handler bound to the Places port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each takes a list of items
// and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares.
export const placeProject = (items: Place[], deps: Deps, o: { atomic?: boolean } = {}) => places.place(items, deps, postgres, o)
export const shareProject = (items: Share[], deps: Deps, o: { atomic?: boolean } = {}) => shares.share(items, deps, postgres, o)

// What a comma-separated field of addresses names, each trimmed, empty
// ones dropped.
const addresses = (typed: string) =>
  typed
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean)

// A share posts the member it is granted to and its amount, typed in the
// base currency; placing a project's members, who leads it, or no one,
// and its members' addresses, comma-separated.
const sharing = { member: { kind: 'text', required: true }, amount: { kind: 'money', required: true, currency: 'base' } } as const satisfies FormFields
const placing = { lead: { kind: 'text' }, members: { kind: 'text' } } as const satisfies FormFields

// A project's pot, its shares and granting one, its project members and setting it;
// a member's shares.
export const slice: Slice = {
  name: 'membership-project',
  queries: contract,
  extends: {
    projects: {
      list: shared,
      item: async (db, id) => (await pot(db, [id]))[0],
      actions: {
        share: plural(
          'membership-project:project:share',
          (form, id) => ({ project: id ?? '', member: form.get('member'), amount: minor(form.get('amount')) }),
          shareProject,
          sharing,
        ),
        place: plural(
          'membership-project:project:place',
          (form, id) => ({ project: id ?? '', lead: form.get('lead') || null, members: addresses(form.get('members')) }),
          placeProject,
          placing,
        ),
      },
    },
    people: {
      item: async (db, id) => (await held(db, [id]))[0],
    },
  },
}
