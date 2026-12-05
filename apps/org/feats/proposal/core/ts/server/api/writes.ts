import type { Deps } from '@cella/org-db'
import * as proposals from '../handlers/proposal.ts'
import * as comments from '../handlers/comment.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/proposals.ts'
import { postgres as threads } from '../drivers/pg/threads.ts'
import type { AddAuthor, Adopt, Change, Draft, Revise } from '../../shared/models/proposal.ts'
import type { BodySave } from '../../shared/models/body.ts'
import type { CommentPost, CommentReact, CommentResolve } from '../../shared/models/comment.ts'

// The feat's writes, each handler bound to the pg driver of its port,
// Proposals or Threads, so the shell, a graft and a test call them by
// name and never see the port (architecture.md, "Ports and drivers").

export const draft = (input: Draft, deps: Deps) => proposals.draft(input, deps, postgres)
export const revise = (input: Revise, deps: Deps) => proposals.revise(input, deps, postgres)
export const publish = (input: Change, deps: Deps) => proposals.publish(input, deps, postgres)
export const withdraw = (input: Change, deps: Deps) => proposals.withdraw(input, deps, postgres)
export const add = (input: AddAuthor, deps: Deps) => proposals.add(input, deps, postgres)
export const adopt = (input: Adopt, deps: Deps) => proposals.adopt(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)

export const postComment = (input: CommentPost, deps: Deps) => comments.postComment(input, deps, threads)
export const resolveComment = (input: CommentResolve, deps: Deps) => comments.resolveComment(input, deps, threads)
export const reactToComment = (input: CommentReact, deps: Deps) => comments.reactToComment(input, deps, threads)
