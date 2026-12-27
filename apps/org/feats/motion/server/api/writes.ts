import type { Db, Deps } from '@cella/org-db'
import * as proposal from '../handlers/propose.ts'
import * as stance from '../handlers/vote.ts'
import * as ballot from '../handlers/cast.ts'
import * as closure from '../handlers/close.ts'
import * as message from '../handlers/post.ts'
import * as policy from '../handlers/adopt.ts'
import * as mandate from '../handlers/policy.ts'
import * as put from '../handlers/put.ts'
import * as foundation from '../handlers/found.ts'
import { postgres } from '../drivers/pg/motions.ts'
import type { Adopt, Close, End, Found, Propose, Ranking, Vote } from '../../shared/models/motion.ts'
import type { Post } from '../../shared/models/thread.ts'
import type { Put } from '../../shared/models/circles.ts'

// The feat's writes, each handler bound to the Motions port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). `proposing`, `closing`,
// `adopting` and `ending` are the writes' specs, one item's write each,
// which a graft extends. Each command takes a list of items and answers
// what applied and what was refused (architecture/record-changes.md, "Plural calls"),
// atomic as its label declares, a caller asking otherwise refused, and is
// named by its op: its verb for a motion, its verb and entity for a
// message and a policy.

export const proposing = (input: Propose) => proposal.proposing(input, postgres)
export const closing = (input: Close) => closure.closing(input, postgres)
export const adopting = (input: Adopt) => policy.adopting(input, postgres)
export const ending = (input: End) => policy.ending(input, postgres)
export const casting = (input: Ranking) => ballot.casting(input, postgres)

type Asked = { atomic?: boolean }

export const propose = (items: Propose[], deps: Deps, o: Asked = {}) => proposal.propose(items, deps, postgres, o)
export const vote = (items: Vote[], deps: Deps, o: Asked = {}) => stance.vote(items, deps, postgres, o)
export const close = (items: Close[], deps: Deps, o: Asked = {}) => closure.close(items, deps, postgres, o)
export const castBallot = (items: Ranking[], deps: Deps, o: Asked = {}) => ballot.cast(items, deps, postgres, o)
export const postMessage = (items: Post[], deps: Deps, o: Asked = {}) => message.post(items, deps, postgres, o)
export const adoptPolicy = (items: Adopt[], deps: Deps, o: Asked = {}) => policy.adopt(items, deps, postgres, o)
export const endPolicy = (items: End[], deps: Deps, o: Asked = {}) => policy.end(items, deps, postgres, o)
export const found = (items: Found[], deps: Deps, o: Asked = {}) => foundation.found(items, deps, postgres, o)
// Motion's part of a founding, whose state and payload the founding's
// write runs inside its own.
export const founding = (input: Found) => foundation.founding(input, postgres)

// Circles' writes: an adoption or an end that grants or revokes the
// mandate a mandate policy carries, and the proposal a motion about a
// circle makes.
export const adoptGranting = (items: Adopt[], deps: Deps, o: Asked = {}) => mandate.adopt(items, deps, postgres, o)
export const endRevoking = (items: End[], deps: Deps, o: Asked = {}) => mandate.end(items, deps, postgres, o)
export const putting = (input: Put, db: Db) => put.putting(input, db, postgres)

// What follows a ranked ballot: the stance it gives, by `vote`, an
// effect citing it.
export const ranked = (request: unknown, deps: Deps) => ballot.ranked(request, deps, postgres)
