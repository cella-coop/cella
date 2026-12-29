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
// name and never see the port (architecture/package.md, "Ports and drivers, laid out"). Each
// command takes a list of items and answers what applied and what was
// refused (architecture/record-changes.md, "Plural calls"), atomic as its label declares.

type Asked = { atomic?: boolean }

export const create = (items: Create[], deps: Deps, o: Asked = {}) => projects.create(items, deps, postgres, o)
export const addMilestone = (items: Add[], deps: Deps, o: Asked = {}) => projects.addMilestone(items, deps, postgres, o)
export const completeMilestone = (items: Complete[], deps: Deps, o: Asked = {}) => projects.completeMilestone(items, deps, postgres, o)
export const budget = (items: Budget[], deps: Deps, o: Asked = {}) => projects.budget(items, deps, postgres, o)
export const archive = (items: Archive[], deps: Deps, o: Asked = {}) => projects.archive(items, deps, postgres, o)
export const icon = (items: Icon[], deps: Deps, o: Asked = {}) => projects.icon(items, deps, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => saving(items, deps, postgres, o)

export const postComment = (items: CommentPost[], deps: Deps, o: Asked = {}) => comments.postComment(items, deps, threads, o)
export const resolveComment = (items: CommentResolve[], deps: Deps, o: Asked = {}) => comments.resolveComment(items, deps, threads, o)
export const reactComment = (items: CommentReact[], deps: Deps, o: Asked = {}) => comments.reactComment(items, deps, threads, o)
