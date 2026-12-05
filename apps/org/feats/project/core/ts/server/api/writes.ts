import type { Deps } from '@cella/org-db'
import * as projects from '../handlers/project.ts'
import * as comments from '../handlers/comment.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/projects.ts'
import { postgres as threads } from '../drivers/pg/threads.ts'
import type { Add, Archive, Budget, Complete, Create, Icon } from '../../shared/models/project.ts'
import type { BodySave } from '../../shared/models/body.ts'
import type { CommentPost, CommentReact, CommentResolve } from '../../shared/models/comment.ts'

// The feat's writes, each handler bound to the pg driver of its port,
// Projects or Threads, so the shell, the importer and a test call them by
// name and never see the port (architecture.md, "Ports and drivers").

export const create = (input: Create, deps: Deps) => projects.create(input, deps, postgres)
export const add = (input: Add, deps: Deps) => projects.add(input, deps, postgres)
export const complete = (input: Complete, deps: Deps) => projects.complete(input, deps, postgres)
export const budget = (input: Budget, deps: Deps) => projects.budget(input, deps, postgres)
export const archive = (input: Archive, deps: Deps) => projects.archive(input, deps, postgres)
export const icon = (input: Icon, deps: Deps) => projects.icon(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)

export const postComment = (input: CommentPost, deps: Deps) => comments.postComment(input, deps, threads)
export const resolveComment = (input: CommentResolve, deps: Deps) => comments.resolveComment(input, deps, threads)
export const reactToComment = (input: CommentReact, deps: Deps) => comments.reactToComment(input, deps, threads)
