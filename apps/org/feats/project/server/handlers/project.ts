import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { decide, words } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import type { Add, Added, Archive, Archived, Budget, Budgeted, Complete, Completed, Create, Created, Icon, Iconed } from '../../shared/models/project.ts'
import { budgetable, rules } from '../../shared/models/rules.ts'
import type { By, OpenProjects } from '../ports/index.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// Each handler reaches the database only through the Projects port, which
// `open` opens on the reader's connection for its load and on the write's
// transaction for the rest; the api hands it the pg driver. Each command
// takes a list of items and runs them as one call, each creation's,
// milestone's, completion's, budget's, archive's and icon's write a load,
// as its reader, a decide, an evolve and an append (architecture/code.md,
// "Handlers", "Plural calls"); the guards still judge each item as the
// notary settles it, the authority.

// A call of `op`, one write for each item, the atomic its label declares
// or its caller asks where the label leaves it to them.
const calling = <I, T, L>(op: Command, items: readonly I[], deps: Deps, o: Asked, spec: (input: I) => Write<T, L>): Promise<Called<T>> =>
  call(deps, op, atomic(actions[op], o.atomic), items.map(spec))

// The command read as the domain event its entry will be, by the actor
// on the verdict date, a budget in the currency its payload names.
const happened = (op: Command, payload: Record<string, unknown>, by: By, base: string) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions }, base)!

// A project's id from its title: lower case, unaccented, words joined by
// hyphens.
export const slug = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)

// Starts a project on the verdict date, in the circle it names or the
// assembly's, named by its id: its id claimed, evolved from none, then
// inserted. A circle named by anything but the id of one there is, its
// name among them, is refused. Its id is
// its slug; a taken one is refused rather than overwritten.
const creating = (input: Create, open: OpenProjects): Write<Created> => {
  const id = input.id ?? slug(input.title)
  return {
    op: 'project:project:create' satisfies Command,
    request: input,
    state: async (tx) => {
      const op = 'project:project:create'
      const port = open(tx)
      const { taken, circle, base, by } = await port.claim(id, input.circle || null)
      if (!circle) {
        throw refusal(`no circle ${input.circle}: a project names its circle by its id`, 'Choose a circle the coop has, by its id.')
      }
      if (taken) {
        throw refusal(`a project ${id} exists already`)
      }
      const named = { project: id, circle, started: by.today, title: input.title, summary: input.summary ?? '', due: input.due || null }
      const next = evolve(null, happened(op, named, by, base), base)
      await port.append(next, null)
      return { project: id, circle, started: next.started }
    },
    // What it was started with, so its entry folds to it.
    payload: (v) => ({ ...v, title: input.title, summary: input.summary ?? '', due: input.due || null }),
  }
}

export async function create(items: readonly Create[], deps: Deps, open: OpenProjects, o: Asked = {}): Promise<Called<Created>> {
  return calling('project:project:create', items, deps, o, (i) => creating(i, open))
}

// How a write over a project loads it: the words a project not there is
// refused in, or one without what `has` asks of it, a rule's reason and
// fix apart where its guard's rule says them; the words an
// archived project is refused in after its day, none for a write one
// takes, an archive; and what the command's event names beyond its
// payload, from the project loaded.
export interface Loading {
  missing: string | { reason: string; fix: string }
  has?: (s: Evolved) => boolean
  live?: string
  made?: (s: Evolved, by: By) => Record<string, unknown>
}

// The project the command names as its reader loads it, before the
// write's transaction: one not there, one without what `has` asks of it,
// or one they cannot read, refused in the words `how` gives, so a
// refusal never tells that a project exists.
export const loading =
  (project: string, open: OpenProjects, how: Loading) =>
  async (db: Db): Promise<Evolved> => {
    const s = await open(db).load(project)
    if (!s || (how.has && !how.has(s))) {
      throw typeof how.missing === 'string' ? refusal(how.missing) : refusal(how.missing.reason, how.missing.fix)
    }
    return s
  }

// Evolves the project its reader loaded by the command's event, its
// milestones as they stand under the project's lock, judged by project's
// rules; and appends what evolve left only where the project is still as
// archived as it was loaded, its version. It returns what evolve left.
const evolving = async (tx: Db, open: OpenProjects, op: Command, payload: { project: string } & Record<string, unknown>, how: Loading, loaded: Evolved) => {
  const port = open(tx)
  const { milestones, base, by } = await port.hold(loaded.id)
  const s = { ...loaded, milestones }
  if (s.archived !== null && how.live !== undefined) {
    throw refusal(`${s.id} was archived on ${s.archived}${how.live}`)
  }
  const next = evolve(s, happened(op, { ...payload, ...how.made?.(s, by) }, by, base), base)
  const judged = { named: payload.project, id: next.id, budget: next.budget, amount: payload.amount ?? null }
  const refused = decide(rules, op, judged)
  if (refused) {
    const { reason, fix } = words(refused, judged)
    throw refusal(reason, fix)
  }
  if (!(await port.append(next, s))) {
    throw refusal(`${s.id} moved on since it was read`)
  }
  return next
}

const frozen = ': its milestones change no more'

// Appends a milestone, numbered after the last its state reads under the
// project's lock, so two added at once take two numbers.
const adding = (input: Add, open: OpenProjects): Write<Added, Evolved> => {
  const how: Loading = {
    missing: `no project ${input.project}`,
    live: frozen,
    made: (s) => ({ n: Math.max(0, ...s.milestones.map((m) => m.n)) + 1 }),
  }
  return {
    op: 'project:milestone:add' satisfies Command,
    request: input,
    load: loading(input.project, open, how),
    state: async (tx, _, s) => {
      const next = await evolving(tx, open, 'project:milestone:add', { project: input.project, title: input.title, due: input.due || null }, how, s)
      return { project: next.id, circle: next.circle, n: Math.max(...next.milestones.map((m) => m.n)) }
    },
    // Its title and due day, so its entry folds to it.
    payload: (v) => ({ ...v, title: input.title, due: input.due || null }),
  }
}

export async function addMilestone(items: readonly Add[], deps: Deps, open: OpenProjects, o: Asked = {}): Promise<Called<Added>> {
  return calling('project:milestone:add', items, deps, o, (i) => adding(i, open))
}

// Completes a milestone on the verdict date; completing it again keeps the
// first day.
const completing = (input: Complete, open: OpenProjects): Write<Completed, Evolved> => {
  const how: Loading = {
    missing: `${input.project} has no milestone ${input.n}`,
    has: (s) => s.milestones.some((m) => m.n === input.n),
    live: frozen,
    made: (_, by) => ({ completed: by.today }),
  }
  return {
    op: 'project:milestone:complete' satisfies Command,
    request: input,
    load: loading(input.project, open, how),
    state: async (tx, _, s) => {
      const next = await evolving(tx, open, 'project:milestone:complete', { project: input.project, n: input.n }, how, s)
      const completed = next.milestones.find((m) => m.n === input.n)!.completed!
      return { project: next.id, circle: next.circle, n: input.n, completed }
    },
    payload: (v) => ({ ...v }),
  }
}

export async function completeMilestone(items: readonly Complete[], deps: Deps, open: OpenProjects, o: Asked = {}): Promise<Called<Completed>> {
  return calling('project:milestone:complete', items, deps, o, (i) => completing(i, open))
}

// Sets the pot, in the project's currency, a budget naming another refused
// before anything is written. Ordered: `project.budgets` checks the write
// set it, and the membership-project graft's guard that it still covers
// the shares. A budget of no project is refused in the words of
// `project.budgets`, its rule's.
const budgeting = (input: Budget, open: OpenProjects): Write<Budgeted, Evolved> => {
  const how: Loading = {
    missing: words(budgetable, { named: input.project }),
    live: '',
    made: (s) => {
      if (input.currency != null && input.currency !== s.currency) {
        throw refusal(`${s.id} is budgeted in ${s.currency}, and this budget is in ${input.currency}`, `set it in ${s.currency}`)
      }
      return { currency: s.currency }
    },
  }
  return {
    op: 'project:project:budget' satisfies Command,
    request: input,
    load: loading(input.project, open, how),
    state: async (tx, _, s) => {
      const next = await evolving(tx, open, 'project:project:budget', { project: input.project, amount: input.amount }, how, s)
      return { ...input, circle: next.circle, currency: next.currency }
    },
    payload: (v) => ({ ...v }),
  }
}

export async function budget(items: readonly Budget[], deps: Deps, open: OpenProjects, o: Asked = {}): Promise<Called<Budgeted>> {
  return calling('project:project:budget', items, deps, o, (i) => budgeting(i, open))
}

// Archives a project on the verdict date: hidden from the lists, kept for
// the books, frozen. Archiving it again keeps the first day.
const archiving = (input: Archive, open: OpenProjects): Write<Archived, Evolved> => {
  const how: Loading = { missing: `no project ${input.project}`, made: (_, by) => ({ archived: by.today }) }
  return {
    op: 'project:project:archive' satisfies Command,
    request: input,
    load: loading(input.project, open, how),
    state: async (tx, _, s) => {
      const next = await evolving(tx, open, 'project:project:archive', { project: input.project }, how, s)
      return { project: next.id, circle: next.circle, archived: next.archived }
    },
    payload: (v) => ({ ...v }),
  }
}

export async function archive(items: readonly Archive[], deps: Deps, open: OpenProjects, o: Asked = {}): Promise<Called<Archived>> {
  return calling('project:project:archive', items, deps, o, (i) => archiving(i, open))
}

// Sets or clears a project's own icon, a cosmetic setting apart from the
// rest: the last write wins.
const picking = (input: Icon, open: OpenProjects): Write<Iconed, Evolved> => {
  const how: Loading = { missing: `no project ${input.project}`, live: '' }
  return {
    op: 'project:project:icon' satisfies Command,
    request: input,
    load: loading(input.project, open, how),
    state: async (tx, _, s) => {
      const next = await evolving(tx, open, 'project:project:icon', { project: input.project, icon: input.icon }, how, s)
      return { project: next.id, circle: next.circle, icon: input.icon }
    },
    payload: (v) => ({ ...v }),
  }
}

export async function icon(items: readonly Icon[], deps: Deps, open: OpenProjects, o: Asked = {}): Promise<Called<Iconed>> {
  return calling('project:project:icon', items, deps, o, (i) => picking(i, open))
}
