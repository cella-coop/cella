import type { Refused, Settled } from '@cella/org-commands'
import { atomic, call, refusal, write, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { creating } from '@cella/org-task/api'
import type { Create, Created } from '@cella/org-task/models'
import { actions, type File } from '../../shared/models/commands.ts'
import { event, evolve, versions, type Filing } from '../../shared/models/evolve.ts'
import type { Filings, OpenFilings } from '../ports/index.ts'

const op = 'project-task:task:file' satisfies keyof typeof actions

// Each handler loads, evolves and appends (architecture/code.md, "Handlers"),
// as expense's grafts do, its ends first loaded as its reader before the
// write's transaction. Project-task declares no rules: the graft's
// trigger, as the notary settles the write, refuses a project or a
// milestone that does not exist, or an archived project, the authority.
// It reaches the database only through the Filings port, which `open`
// opens on the reader's connection for the ends and on the write's
// transaction for the rest; the api hands it the pg driver.

// What a filing loads as its reader, before the write's transaction: the
// task it files, where it names one, and the project, each not there, or
// one they cannot read, refused in the same words as the graft's trigger
// refuses one not there, so a refusal never tells that either exists.
const loading = (task: string | null, project: string, open: OpenFilings) => async (db: Db): Promise<void> => {
  const ends = await open(db).ends(task, project)
  if (!ends.task) {
    throw refusal(`no task ${task}`)
  }
  if (!ends.project) {
    throw refusal(`no project ${project}`)
  }
}

// The task loaded with its filing, a task not there refused before
// anything is written, in the words of the graft's trigger; the command
// read as its domain event, `filed`, by the actor on the verdict date, and
// evolved on the filing loaded; and the filing evolve leaves appended. It
// returns the task's circle, which the guards read.
async function placing(filings: Filings, on: 'project-task:task:file' | 'task:task:create', f: File): Promise<{ circle: string; next: Filing }> {
  const { task, filed, by } = await filings.load(f.task)
  if (!task) {
    throw refusal(`no task ${f.task}`)
  }
  const e = event({ n: 0, op: on, actor: by.actor, date: by.today, payload: { task: task.id, project: f.project, milestone: f.milestone ?? null }, v: versions })!
  const next = evolve(new Map(filed ? [[filed.task, filed]] : []), e).get(task.id)!
  await filings.append(next)
  return { circle: task.circle, next }
}

// One task filed under a project, and one of its milestones if named;
// filing it again moves it. The payload names the task's circle, which
// the guards read.
export const filing = (input: File, open: OpenFilings): Write<File & { circle?: string }> => ({
  op,
  request: input,
  load: loading(input.task, input.project, open),
  state: async (tx: Db) => {
    const { circle } = await placing(open(tx), op, input)
    return { ...input, circle }
  },
  payload: (v) => ({ ...v }),
})

// Files tasks, each item alone, as its label declares; a task named twice
// in a call ends filed as its later item says.
export async function file(items: readonly File[], deps: Deps, open: OpenFilings, o: { atomic?: boolean } = {}): Promise<Called<File & { circle?: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => filing(i, open)))
}

export interface Within extends Create {
  project: string
  milestone?: number
}

// A new task already in a project: the task feat's creation, by its own
// load, decide, evolve and append, then its filing, in one transaction
// under one verdict, the creation's op, one task at a time until task's
// own calls take lists.
export async function within(input: Within, deps: Deps, open: OpenFilings): Promise<Settled<Created & { project: string }> | Refused> {
  const { project, milestone, ...task } = input
  const w = creating(task)
  return write(deps, {
    op: w.op,
    request: input,
    load: loading(null, project, open),
    state: async (tx, proof) => {
      const made = await w.state(tx, proof)
      await placing(open(tx), 'task:task:create', { task: made.task, project, milestone })
      return { ...made, project }
    },
    // Where the task was filed, which this graft's fold of the creation
    // writes.
    payload: (v) => ({ ...w.payload(v), project: v.project, milestone: milestone ?? null }),
  })
}
