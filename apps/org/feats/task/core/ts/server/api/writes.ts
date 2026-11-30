import type { Deps } from '@cella/org-db'
import * as tasks from '../handlers/task.ts'
import * as comments from '../handlers/comment.ts'
import { postgres } from '../drivers/pg/tasks.ts'
import { postgres as threads } from '../drivers/pg/threads.ts'
import type { Change, Complete, Create, Fill, Move, Save } from '../../shared/models/task.ts'
import type { Post, React, Resolve } from '../../shared/models/comment.ts'

// The feat's writes, each handler bound to the pg driver of its port,
// Tasks or Threads, so the shell, a graft and a test call them by name
// and never see the port (architecture.md, "Ports and drivers").

export const creating = (input: Create) => tasks.creating(input, postgres)

export const create = (input: Create, deps: Deps) => tasks.create(input, deps, postgres)
export const move = (input: Move, deps: Deps) => tasks.move(input, deps, postgres)
export const change = (input: Change, deps: Deps) => tasks.change(input, deps, postgres)
export const complete = (input: Complete, deps: Deps) => tasks.complete(input, deps, postgres)
export const fill = (input: Fill, deps: Deps) => tasks.fill(input, deps, postgres)
export const save = (input: Save, deps: Deps) => tasks.save(input, deps, postgres)

export const post = (input: Post, deps: Deps) => comments.post(input, deps, threads)
export const resolve = (input: Resolve, deps: Deps) => comments.resolve(input, deps, threads)
export const react = (input: React, deps: Deps) => comments.react(input, deps, threads)
