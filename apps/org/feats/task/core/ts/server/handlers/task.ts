import type { Outcome } from '@cella/org-actions'
import { personal, refusal, write, type Deps, type Write } from '@cella/org-db'
import { filling } from '@cella/org-field/api'
import type { actions } from '../../shared/models/actions.ts'
import type { Change, Changed, Complete, Create, Created, Fill, Filled, Move, Moved, Save, Saved } from '../../shared/models/task.ts'
import type { OpenTasks } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Each handler reaches the database only through the Tasks port, which
// `open` opens on the write's transaction; the api hands it the pg driver.

// Creates a task on the verdict date, numbered by the server, in its
// table's default circle. A graft that files a new task under something
// of its own, as a project, runs this in its own write. The payload
// names the circle the task was made in, as the insert wrote it, which
// the guards read.
export const creating = (input: Create, open: OpenTasks): Write<Created> => ({
  op: 'task:task:create' satisfies Action,
  request: input,
  state: (tx) => open(tx).create(input),
  // The task as it was made, which its fold writes. The title may name a
  // person, so the log keeps its commitment and the vault the title.
  payload: (v) => ({
    ...v,
    title: personal('task.task.title', v.task, input.title),
    priority: input.priority ?? 'normal',
    due: input.due || null,
    status: input.status ?? 'next',
  }),
})

export async function create(input: Create, deps: Deps, open: OpenTasks): Out<'task:task:create', Created> {
  return write(deps, creating(input, open))
}

// Sets the status register, short of done: moving a done task back
// reopens it. The payload names the task's circle, read from it, which
// the guards read.
export async function move(input: Move, deps: Deps, open: OpenTasks): Out<'task:task:move', Moved> {
  return write(deps, {
    op: 'task:task:move' satisfies Action,
    request: input,
    state: async (tx) => {
      const circle = await open(tx).move(input)
      if (!circle) {
        throw refusal(`no task ${input.task}`)
      }
      return { task: input.task, circle, status: input.status, completed: null }
    },
    payload: (v) => ({ ...v }),
  })
}

// Sets the priority or the due day, whichever the input names; a due day
// of null clears it. The entry carries what it changed, which its fold
// sets, and names the task's circle, read from it, which the guards read.
export async function change(input: Change, deps: Deps, open: OpenTasks): Out<'task:task:set', Changed> {
  return write(deps, {
    op: 'task:task:set' satisfies Action,
    request: input,
    state: async (tx) => {
      const circle = await open(tx).change(input)
      if (!circle) {
        throw refusal(`no task ${input.task}`)
      }
      const changed: Changed = { task: input.task, circle }
      if (input.priority !== undefined) {
        changed.priority = input.priority
      }
      if (input.due !== undefined) {
        changed.due = input.due
      }
      return changed
    },
    payload: (v) => ({ ...v }),
  })
}

// Fills a custom field on a task, core field's, by `filling` inside this
// write, on the task's Ref in its circle, which the handler reads from
// it; a value of null clears it. The payload names the circle, which the
// guards read, and the fill made, which `task.fills` judges.
export async function fill(input: Fill, deps: Deps, open: OpenTasks): Out<'task:task:fill', Filled> {
  return write(deps, {
    op: 'task:task:fill' satisfies Action,
    request: input,
    state: async (tx) => {
      const circle = await open(tx).circle(input.task)
      if (!circle) {
        throw refusal(`no task ${input.task}`)
      }
      const made = await filling(tx, { field: input.field, record: `tasks/${input.task}`, circle, value: input.value })
      return { ...input, circle, record: made.record, filled: made.filled }
    },
    payload: (v) => ({ ...v }),
  })
}

// Sets the status done on the verdict date; completing a done task keeps
// its first day. The payload names the task's circle, read from it,
// which the guards read.
export async function complete(input: Complete, deps: Deps, open: OpenTasks): Out<'task:task:complete', Moved> {
  return write(deps, {
    op: 'task:task:complete' satisfies Action,
    request: input,
    state: async (tx) => {
      const done = await open(tx).complete(input.task)
      if (!done) {
        throw refusal(`no task ${input.task}`)
      }
      return { task: input.task, circle: done.circle, status: 'done' as const, completed: done.completed }
    },
    payload: (v) => ({ ...v }),
  })
}

// Saves a task's body: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's guard
// asks holds `discuss` in the task's circle, as the saver must. The
// payload names the circle the handler read, which the power's guard
// reads. Its `base`, the hash of the saved body the browser merged, goes
// in the payload with `replaced`, the hash of the body it replaces, read
// under the row's lock; the feat's guard refuses the save where they
// differ, so a stale snapshot never erases another editor's save. A
// snapshot with no canonical form is refused by the column.
export async function save(input: Save, deps: Deps, open: OpenTasks): Out<'task:body:save', Saved> {
  let snapshot: unknown = null
  let replaced = ''
  return write(deps, {
    op: 'task:body:save' satisfies Action,
    request: input,
    state: async (tx) => {
      const tasks = open(tx)
      replaced = await tasks.lock(input.task)
      const saved = await tasks.save(input.task, input.snapshot)
      if (!saved) {
        throw refusal(`no task ${input.task}`)
      }
      snapshot = saved.snapshot
      return { task: input.task, circle: saved.circle }
    },
    // The log keeps the snapshot, in hex or, where its body is personal, as
    // its commitment (`cella.body_logged`), which its fold sets the body by,
    // the base it was merged from and the hash of the body it replaced, and
    // who contributed to it since the last.
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  })
}
