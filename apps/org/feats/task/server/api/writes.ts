import type { Deps } from '@cella/org-db'
import * as tasks from '../handlers/task.ts'
import * as comments from '../handlers/comment.ts'
import { postgres } from '../drivers/pg/tasks.ts'
import { postgres as threads } from '../drivers/pg/threads.ts'
import type { Change, Complete, Create, Move, Save } from '../../shared/models/task.ts'
import type { Post, React, Resolve } from '../../shared/models/comment.ts'

// The feat's writes, each handler bound to the pg driver of its port,
// Tasks or Threads, so the shell, a graft and a test call them by name
// and never see the port (architecture/package.md, "Ports and drivers, laid out"). Each
// command takes a list of items and answers what applied and what was
// refused (architecture/record-changes.md, "Plural calls"), atomic as its label
// declares; the spec is one item's write, which a graft wraps.

export const creating = (input: Create) => tasks.creating(input, postgres)

type Asked = { atomic?: boolean }

export const create = (items: Create[], deps: Deps, o: Asked = {}) => tasks.create(items, deps, postgres, o)
export const move = (items: Move[], deps: Deps, o: Asked = {}) => tasks.move(items, deps, postgres, o)
export const set = (items: Change[], deps: Deps, o: Asked = {}) => tasks.set(items, deps, postgres, o)
export const complete = (items: Complete[], deps: Deps, o: Asked = {}) => tasks.complete(items, deps, postgres, o)
export const saveBody = (items: Save[], deps: Deps, o: Asked = {}) => tasks.saveBody(items, deps, postgres, o)

export const postComment = (items: Post[], deps: Deps, o: Asked = {}) => comments.post(items, deps, threads, o)
export const resolveComment = (items: Resolve[], deps: Deps, o: Asked = {}) => comments.resolve(items, deps, threads, o)
export const reactComment = (items: React[], deps: Deps, o: Asked = {}) => comments.react(items, deps, threads, o)
