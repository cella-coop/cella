import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Add, Added, Archive, Archived, Budget, Budgeted, Complete, Completed, Create, Created, Icon, Iconed } from '../../shared/models/project.ts'
import type { OpenProjects } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Each handler reaches the database only through the Projects port, which
// `open` opens on the write's transaction; the api hands it the pg driver.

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

// Starts a project on the verdict date. Its id is its slug; a taken one
// is refused rather than overwritten.
export async function create(input: Create, deps: Deps, open: OpenProjects): Out<'project:project:create', Created> {
  const id = input.id ?? slug(input.title)
  return write(deps, {
    op: 'project:project:create' satisfies Action,
    request: input,
    state: async (tx) => {
      const projects = open(tx)
      if (await projects.taken(id)) {
        throw new Error(`a project ${id} exists already`)
      }
      const { started, circle } = await projects.create(id, input)
      return { project: id, circle, started }
    },
    // What it was started with, so its entry folds to it.
    payload: (v) => ({ ...v, title: input.title, summary: input.summary ?? '', due: input.due || null }),
  })
}

// Appends a milestone, numbered after the last under the project's lock,
// so two added at once take two numbers.
export async function add(input: Add, deps: Deps, open: OpenProjects): Out<'project:milestone:add', Added> {
  return write(deps, {
    op: 'project:milestone:add' satisfies Action,
    request: input,
    state: async (tx) => {
      const projects = open(tx)
      const circle = await projects.hold(input.project)
      if (circle === null) {
        throw refusal(`no project ${input.project}`)
      }
      const n = await projects.add(input.project, input.title, input.due || null)
      return { project: input.project, circle, n }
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
      const done = await open(tx).complete(input.project, input.n)
      if (!done) {
        throw refusal(`${input.project} has no milestone ${input.n}`)
      }
      return { project: input.project, circle: done.circle, n: input.n, completed: done.completed }
    },
    payload: (v) => ({ ...v }),
  })
}

// Sets the pot. Ordered: `project.budgets` checks the write set it, and
// the membership-project graft's guard that it still covers the shares.
// A budget of no project is refused in the words of `project.budgets`.
export async function budget(input: Budget, deps: Deps, open: OpenProjects): Out<'project:project:budget', Budgeted> {
  return write(deps, {
    op: 'project:project:budget' satisfies Action,
    request: input,
    state: async (tx) => {
      const set = await open(tx).budget(input.project, input.amount)
      if (!set) {
        throw refusal(`no project ${input.project}`)
      }
      return { ...input, circle: set.circle, currency: set.currency }
    },
    payload: (v) => ({ ...v }),
  })
}

// Archives a project on the verdict date: hidden from the lists, kept for
// the books, frozen.
export async function archive(input: Archive, deps: Deps, open: OpenProjects): Out<'project:project:archive', Archived> {
  return write(deps, {
    op: 'project:project:archive' satisfies Action,
    request: input,
    state: async (tx) => {
      const archived = await open(tx).archive(input.project)
      if (!archived) {
        throw refusal(`no project ${input.project}`)
      }
      return { project: input.project, circle: archived.circle, archived: archived.archived }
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
      const circle = await open(tx).icon(input.project, input.icon)
      if (circle === null) {
        throw refusal(`no project ${input.project}`)
      }
      return { project: input.project, circle, icon: input.icon }
    },
    payload: (v) => ({ ...v }),
  })
}
