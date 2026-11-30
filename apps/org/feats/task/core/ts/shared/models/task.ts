import type { Defined, Value } from '@cella/org-field/models'
import type { Canon, Comment } from '@cella/org-body/models'
import { status } from './status.ts'

export type Status = (typeof status.states)[number]['value']
export const statuses: Status[] = status.states.map((s) => s.value)

export const priorities = ['urgent', 'high', 'normal', 'low'] as const
export type Priority = (typeof priorities)[number]

export interface Task {
  id: string
  title: string
  status: Status
  priority: Priority
  due: string | null
  created: string
  completed: string | null
}

export interface Create {
  title: string
  priority?: Priority
  due?: string
  status?: Exclude<Status, 'done'>
}

export interface Created {
  task: string
  circle: string
  created: string
}

// A move between the statuses short of done; done is a completion.
export interface Move {
  task: string
  status: Exclude<Status, 'done'>
}

export interface Complete {
  task: string
}

export interface Moved {
  task: string
  circle: string
  status: Status
  completed: string | null
}

// A task as its page reads it: its body as a Loro snapshot in base64,
// which the browser's editor opens, and its canonical form, which the
// page draws until it does, null both where it has none yet, and whether
// erasure took it. Its
// comments, oldest first, whether the reader may discuss it, posting,
// resolving and reacting, and whether its circle has reactions on. Whom
// a mention may name is edit-time data, read by the comment box on its
// own once it mounts, not part of this page.
export interface Page extends Task {
  snapshot: string | null
  canon: Canon | null
  erased: boolean
  comments: Comment[]
  discuss: boolean
  reactions: boolean
  // Its custom fields, each with its value, read behind its own read by
  // its slice's item, none where a page is read alone.
  fields?: Defined[]
}

// An editor's save of a task's body: the merged snapshot as its browser
// holds it, the hash of the saved body it merged, empty for none, and who
// contributed since the last save, by address.
export interface Save {
  task: string
  snapshot: Uint8Array
  base: string
  contributors: string[]
}

export interface Saved {
  task: string
  circle: string
}

// A change of a task's priority or its due day, one at a time as the
// page's popovers make them; a due day of null clears it.
export interface Change {
  task: string
  priority?: Priority
  due?: string | null
}

export interface Changed {
  task: string
  circle: string
  priority?: Priority
  due?: string | null
}

// A custom field's value to set on a task, by the field's id, null
// clearing it, and its type, as the page's property posts it.
export interface Fill {
  task: string
  field: string
  value: Value
}

// A fill made: the task's circle, the task's Ref and the fill core field
// made of it.
export interface Filled extends Fill {
  circle: string
  record: string
  filled: string
}
