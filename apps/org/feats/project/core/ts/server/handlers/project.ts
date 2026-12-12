import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import { decide } from '@cella/org-models'
import type { actions } from '../../shared/models/actions.ts'
import { event, evolve, type Evolved } from '../../shared/models/evolve.ts'
import type { Add, Added, Archive, Archived, Budget, Budgeted, Complete, Completed, Create, Created, Icon, Iconed } from '../../shared/models/project.ts'
import { rules } from '../../shared/models/rules.ts'
import type { By, OpenProjects, Projects } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Each handler reaches the database only through the Projects port, which
// `open` opens on the write's transaction; the api hands it the pg driver.
// Each creation, milestone, completion, budget, archive and icon is a
// load, a decide, an evolve and an append (architecture.md, "Handlers");
// the guards still judge the write as the notary settles it, the
// authority.

// The command read as the domain event its entry will be, by the actor
// on the verdict date, a budget in the currency its payload names.
const happened = (op: Action, payload: Record<string, unknown>, by: By, base: string) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload }, base)!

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
// assembly's: its id claimed, evolved from none, then inserted. Its id is
// its slug; a taken one is refused rather than overwritten.
export async function create(input: Create, deps: Deps, open: OpenProjects): Out<'project:project:create', Created> {
  const id = input.id ?? slug(input.title)
  return write(deps, {
    op: 'project:project:create' satisfies Action,
    request: input,
    state: async (tx) => {
      const op = 'project:project:create'
      const port = open(tx)
      const { taken, circle, base, by } = await port.claim(id, input.circle || null)
      if (taken) {
        throw new Error(`a project ${id} exists already`)
      }
      const named = { project: id, circle, started: by.today, title: input.title, summary: input.summary ?? '', due: input.due || null }
      const next = evolve(null, happened(op, named, by, base), base)
      await port.append(next, null)
      return { project: id, circle, started: next.started }
    },
    // What it was started with, so its entry folds to it.
    payload: (v) => ({ ...v, title: input.title, summary: input.summary ?? '', due: input.due || null }),
  })
}

// How a write over a project loads it: the words a project not there is
// refused in, or one without what `has` asks of it; the words an
// archived project is refused in after its day, none for a write one
// takes, an archive; and what the command's event names beyond its
// payload, from the project loaded.
interface Loading {
  missing: string
  has?: (s: Evolved) => boolean
  live?: string
  made?: (s: Evolved, by: By) => Record<string, unknown>
}

// Loads the project the command names, refusing it as `how` says;
// evolves it by the command's event, judged by project's rules; and
// appends what evolve left only where the project is still as archived
// as it was loaded, its version. It returns what evolve left.
const evolving = async (port: Projects, op: Action, payload: { project: string } & Record<string, unknown>, how: Loading) => {
  const { project: s, base, by } = await port.load(payload.project)
  if (!s || (how.has && !how.has(s))) {
    throw refusal(how.missing)
  }
  if (s.archived !== null && how.live !== undefined) {
    throw refusal(`${s.id} was archived on ${s.archived}${how.live}`)
  }
  const next = evolve(s, happened(op, { ...payload, ...how.made?.(s, by) }, by, base), base)
  const refused = decide(rules, op, { id: next.id, budget: next.budget, amount: payload.amount ?? null })
  if (refused) {
    throw refusal(`${refused.refuse.reason}. ${refused.refuse.fix}`)
  }
  if (!(await port.append(next, s))) {
    throw refusal(`${s.id} moved on since it was read`)
  }
  return next
}

const frozen = ': its milestones change no more'

// Appends a milestone, numbered after the last the load read under the
// project's lock, so two added at once take two numbers.
export async function add(input: Add, deps: Deps, open: OpenProjects): Out<'project:milestone:add', Added> {
  return write(deps, {
    op: 'project:milestone:add' satisfies Action,
    request: input,
    state: async (tx) => {
      const next = await evolving(open(tx), 'project:milestone:add', { project: input.project, title: input.title, due: input.due || null }, {
        missing: `no project ${input.project}`,
        live: frozen,
        made: (s) => ({ n: Math.max(0, ...s.milestones.map((m) => m.n)) + 1 }),
      })
      return { project: next.id, circle: next.circle, n: Math.max(...next.milestones.map((m) => m.n)) }
    },
    // Its title and due day, so its entry folds to it.
    payload: (v) => ({ ...v, title: input.title, due: input.due || null }),
  })
}

// Completes a milestone on the verdict date; completing it again keeps the
// first day.
export async function complete(input: Complete, deps: Deps, open: OpenProjects): Out<'project:milestone:complete', Completed> {
  return write(deps, {
    op: 'project:milestone:complete' satisfies Action,
    request: input,
    state: async (tx) => {
      const next = await evolving(open(tx), 'project:milestone:complete', { project: input.project, n: input.n }, {
        missing: `${input.project} has no milestone ${input.n}`,
        has: (s) => s.milestones.some((m) => m.n === input.n),
        live: frozen,
        made: (_, by) => ({ completed: by.today }),
      })
      const completed = next.milestones.find((m) => m.n === input.n)!.completed!
      return { project: next.id, circle: next.circle, n: input.n, completed }
    },
    payload: (v) => ({ ...v }),
  })
}

// Sets the pot, in the project's currency. Ordered: `project.budgets`
// checks the write set it, and the membership-project graft's guard that
// it still covers the shares. A budget of no project is refused in the
// words of `project.budgets`.
export async function budget(input: Budget, deps: Deps, open: OpenProjects): Out<'project:project:budget', Budgeted> {
  return write(deps, {
    op: 'project:project:budget' satisfies Action,
    request: input,
    state: async (tx) => {
      const next = await evolving(open(tx), 'project:project:budget', { project: input.project, amount: input.amount }, {
        missing: `no project ${input.project}`,
        live: '',
        made: (s) => ({ currency: s.currency }),
      })
      return { ...input, circle: next.circle, currency: next.currency }
    },
    payload: (v) => ({ ...v }),
  })
}

// Archives a project on the verdict date: hidden from the lists, kept for
// the books, frozen. Archiving it again keeps the first day.
export async function archive(input: Archive, deps: Deps, open: OpenProjects): Out<'project:project:archive', Archived> {
  return write(deps, {
    op: 'project:project:archive' satisfies Action,
    request: input,
    state: async (tx) => {
      const next = await evolving(open(tx), 'project:project:archive', { project: input.project }, {
        missing: `no project ${input.project}`,
        made: (_, by) => ({ archived: by.today }),
      })
      return { project: next.id, circle: next.circle, archived: next.archived }
    },
    payload: (v) => ({ ...v }),
  })
}

// Sets or clears a project's own icon, a cosmetic setting apart from the
// rest: the last write wins.
export async function icon(input: Icon, deps: Deps, open: OpenProjects): Out<'project:project:icon', Iconed> {
  return write(deps, {
    op: 'project:project:icon' satisfies Action,
    request: input,
    state: async (tx) => {
      const next = await evolving(open(tx), 'project:project:icon', { project: input.project, icon: input.icon }, {
        missing: `no project ${input.project}`,
        live: '',
      })
      return { project: next.id, circle: next.circle, icon: input.icon }
    },
    payload: (v) => ({ ...v }),
  })
}
