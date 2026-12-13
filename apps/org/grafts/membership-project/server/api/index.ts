// The graft's writes, POST /api/membership-project/<op> once the server
// exists, its reads, and its slice, which the shell mounts.
import { action, minor, type Deps, type Slice } from '@cella/org-db'
import * as crews from '../handlers/crew.ts'
import * as shares from '../handlers/share.ts'
import { postgres } from '../drivers/pg/crews.ts'
import { held, pot, shared } from '../drivers/pg/share.ts'
import type { Crew, Share } from '../../shared/models/actions.ts'
import { contract } from './contract.ts'

export { held, pot, shared } from '../drivers/pg/share.ts'

// The graft's writes, each handler bound to the Crews port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").
export const crew = (input: Crew, deps: Deps) => crews.crew(input, deps, postgres)
export const share = (input: Share, deps: Deps) => shares.share(input, deps, postgres)

// What a comma-separated field of addresses names, each trimmed, empty
// ones dropped.
const addresses = (typed: string) =>
  typed
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean)

// A project's pot, its shares and granting one, its crew and setting it;
// a member's shares.
export const slice: Slice = {
  name: 'membership-project',
  queries: contract,
  extends: {
    projects: {
      list: shared,
      item: pot,
      actions: {
        share: action(
          'membership-project:project:share',
          (form, id) => ({ project: id ?? '', member: form.get('member'), amount: minor(form.get('amount')) }),
          share,
        ),
        crew: action(
          'membership-project:project:crew',
          (form, id) => ({ project: id ?? '', lead: form.get('lead') || null, members: addresses(form.get('members')) }),
          crew,
        ),
      },
    },
    people: {
      item: held,
    },
  },
}
