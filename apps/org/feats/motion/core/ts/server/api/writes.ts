import type { Db, Deps } from '@cella/org-db'
import * as proposal from '../handlers/propose.ts'
import * as stance from '../handlers/vote.ts'
import * as closure from '../handlers/close.ts'
import * as message from '../handlers/post.ts'
import * as policy from '../handlers/adopt.ts'
import * as mandate from '../handlers/policy.ts'
import * as put from '../handlers/put.ts'
import { postgres } from '../drivers/pg/motions.ts'
import type { Adopt, Close, End, Propose, Vote } from '../../shared/models/motion.ts'
import type { Post } from '../../shared/models/thread.ts'
import type { Put } from '../../shared/models/circles.ts'

// The feat's writes, each handler bound to the Motions port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").

export const proposing = (input: Propose) => proposal.proposing(input, postgres)
export const closing = (input: Close) => closure.closing(input, postgres)
export const adopting = (input: Adopt) => policy.adopting(input, postgres)
export const ending = (input: End) => policy.ending(input, postgres)

export const propose = (input: Propose, deps: Deps) => proposal.propose(input, deps, postgres)
export const vote = (input: Vote, deps: Deps) => stance.vote(input, deps, postgres)
export const close = (input: Close, deps: Deps) => closure.close(input, deps, postgres)
export const post = (input: Post, deps: Deps) => message.post(input, deps, postgres)
export const adopt = (input: Adopt, deps: Deps) => policy.adopt(input, deps, postgres)
export const end = (input: End, deps: Deps) => policy.end(input, deps, postgres)

// Circles' writes: an adoption or an end that grants or revokes the
// mandate a mandate policy carries, and the proposal a motion about a
// circle makes.
export const adoptGranting = (input: Adopt, deps: Deps) => mandate.adopt(input, deps, postgres)
export const endRevoking = (input: End, deps: Deps) => mandate.end(input, deps, postgres)
export const putting = (input: Put, db: Db) => put.putting(input, db, postgres)
