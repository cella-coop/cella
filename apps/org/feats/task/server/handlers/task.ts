import { atomic, call, personal, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import type { Change, Changed, Complete, Create, Created, Move, Moved, Save, Saved } from '../../shared/models/task.ts'
import type { By, OpenTasks } from '../ports/index.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// Each handler reaches the database only through the Tasks port, which
// `open` opens on the reader's connection for its load and on the write's
// transaction for the rest; the api hands it the pg driver. Each command
// takes a list of items and runs them as one call, each creation's,
// move's, completion's and change's write a load, as its reader, an
// evolve and an append (architecture/code.md, "Handlers", "Plural calls"); task's
// rules judge only its comments, so nothing is decided between the two,
// and the guards still judge each item as the notary settles it, the
// authority.

// A call of `op`, one write for each item, the atomic its label declares
// or its caller asks where the label leaves it to them.
const calling = <I, T, L>(op: Command, items: readonly I[], deps: Deps, o: Asked, spec: (input: I) => Write<T, L>): Promise<Called<T>> =>
  call(deps, op, atomic(actions[op], o.atomic), items.map(spec))

// The command read as the domain event its entry will be, by the actor
// on the verdict date.
const happened = (op: Command, payload: Record<string, unknown>, by: By) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions })!

// The title stands as a commitment the notary makes as it settles;
// evolve reads only that it is there.
const pending = { $commit: '' }

// Creates a task on the verdict date, numbered by the server, in the
// assembly's circle: its number reserved, evolved from none, then
// inserted. A graft that files a new task under something of its own,
// as a project, runs this in its own write. The payload names the circle
// the task was made in, which the guards read.
export const creating = (input: Create, open: OpenTasks): Write<Created> => ({
  op: 'task:task:create' satisfies Command,
  request: input,
  state: async (tx) => {
    const op = 'task:task:create'
    const port = open(tx)
    const { task, circle, by } = await port.claim()
    const named = { task, title: pending, priority: input.priority ?? 'normal', due: input.due || null, status: input.status ?? 'next' }
    const next = evolve(null, happened(op, named, by))
    await port.append(next, null, { circle, title: input.title })
    return { task, circle, created: next.created }
  },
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

// Creates tasks, each item alone.
export async function create(items: readonly Create[], deps: Deps, open: OpenTasks, o: Asked = {}): Promise<Called<Created>> {
  return calling('task:task:create', items, deps, o, (i) => creating(i, open))
}

// A task as its reader loads it, before the write's transaction, with its
// owning circle: one not there, or one they cannot read, refused in the
// same words, so a refusal never tells that a task exists.
type Loaded = { task: Evolved; circle: string }
const loading = (task: string, open: OpenTasks) => async (db: Db): Promise<Loaded> => {
  const loaded = await open(db).load(task)
  if (!loaded) {
    throw refusal(`no task ${task}`)
  }
  return loaded
}

// Evolves the task its reader loaded by the command's event, and appends
// what evolve left only where the task is still in the status it was
// loaded in, its version. It returns what evolve left and the task's
// owning circle, read with it, which the guards read.
const evolving = async (tx: Db, open: OpenTasks, op: Command, payload: { task: string } & Record<string, unknown>, { task: s, circle }: Loaded) => {
  const port = open(tx)
  const next = evolve(s, happened(op, payload, await port.by()))
  if (!(await port.append(next, s))) {
    throw refusal(`${s.id} moved on since it was read`)
  }
  return { next, circle }
}

// Sets the status register, short of done: moving a done task back
// reopens it, and a move to done is refused before evolve, a
// completion's to make, ahead of its load. The payload names the task's
// circle, which the guards read.
const moving = (input: Move, open: OpenTasks): Write<Moved, Loaded> => ({
  op: 'task:task:move' satisfies Command,
  request: input,
  load: async (db) => {
    if ((input.status as string) === 'done') {
      throw refusal(`${input.task} is made done by its completion, never a move`)
    }
    return loading(input.task, open)(db)
  },
  state: async (tx, _, loaded) => {
    const { next, circle } = await evolving(tx, open, 'task:task:move', { task: input.task, status: input.status }, loaded)
    return { task: next.id, circle, status: input.status, completed: null }
  },
  payload: (v) => ({ ...v }),
})

export async function move(items: readonly Move[], deps: Deps, open: OpenTasks, o: Asked = {}): Promise<Called<Moved>> {
  return calling('task:task:move', items, deps, o, (i) => moving(i, open))
}

// Sets the priority or the due day, whichever the input names; a due day
// of null clears it. The entry carries what it changed, which its fold
// sets, and names the task's circle, which the guards read.
const setting = (input: Change, open: OpenTasks): Write<Changed, Loaded> => ({
  op: 'task:task:set' satisfies Command,
  request: input,
  load: loading(input.task, open),
  state: async (tx, _, loaded) => {
    const named: { task: string; priority?: Change['priority']; due?: Change['due'] } = { task: input.task }
    if (input.priority !== undefined) {
      named.priority = input.priority
    }
    if (input.due !== undefined) {
      named.due = input.due
    }
    const { circle } = await evolving(tx, open, 'task:task:set', named, loaded)
    return { ...named, circle }
  },
  payload: (v) => ({ ...v }),
})

export async function set(items: readonly Change[], deps: Deps, open: OpenTasks, o: Asked = {}): Promise<Called<Changed>> {
  return calling('task:task:set', items, deps, o, (i) => setting(i, open))
}

// Sets the status done on the verdict date; completing a done task keeps
// its first day. The payload names the task's circle, which the guards
// read.
const completing = (input: Complete, open: OpenTasks): Write<Moved, Loaded> => ({
  op: 'task:task:complete' satisfies Command,
  request: input,
  load: loading(input.task, open),
  state: async (tx, _, loaded) => {
    const { next, circle } = await evolving(tx, open, 'task:task:complete', { task: input.task }, loaded)
    return { task: next.id, circle, status: 'done' as const, completed: next.completed }
  },
  payload: (v) => ({ ...v }),
})

export async function complete(items: readonly Complete[], deps: Deps, open: OpenTasks, o: Asked = {}): Promise<Called<Moved>> {
  return calling('task:task:complete', items, deps, o, (i) => completing(i, open))
}

// Saves a task's body: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's guard
// asks holds `discuss` in the task's circle, as the saver must. The task
// is loaded as its saver reads it first, one they cannot read refused as
// one not there. The
// payload names the circle the handler read, which the power's guard
// reads. Its `base`, the hash of the saved body the browser merged, goes
// in the payload with `replaced`, the hash of the body it replaces, read
// under the row's lock; the feat's guard refuses the save where they
// differ, so a stale snapshot never erases another editor's save. A
// snapshot with no canonical form is refused by the column.
const saving = (input: Save, open: OpenTasks): Write<Saved, Loaded> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op: 'task:body:save' satisfies Command,
    request: input,
    load: loading(input.task, open),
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
  }
}

// Saves tasks' bodies, a call of saves, whole or not.
export async function saveBody(items: readonly Save[], deps: Deps, open: OpenTasks, o: Asked = {}): Promise<Called<Saved>> {
  return calling('task:body:save', items, deps, o, (i) => saving(i, open))
}
