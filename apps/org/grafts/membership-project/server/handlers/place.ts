import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide } from '@cella/org-models'
import { actions, type Place } from '../../shared/models/actions.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { OpenPlaces } from '../ports/index.ts'
import { loading } from './project.ts'

const op = 'membership-project:project:place' satisfies keyof typeof actions

// One project's members, who leads it and who's on it, independent of who
// edits it: the lead replaced by the one named, or by no one, and the
// members replaced by the whole list named. It loads, decides, evolves
// and appends (architecture.md, "Handlers"), as expense's grafts do: the
// project, as its reader loads it before the write's transaction, one not
// there or one its actor cannot read refused there, and again with its
// project members in the write's transaction, a project not there refused
// before anything is written, each in the words of the graft's guard
// (`membership_project.places`); the command read as its domain event,
// `placed`, by the actor on the verdict date, and evolved on the project members
// loaded; judged by membership-project's rules over the project, in the
// rule's words, so one archived is refused though an empty placing writes no
// row; and appended. The guard judges it again as the notary settles it,
// the authority, and the trigger refuses one not an active member. The
// payload names the project's circle, which the guards read. It reaches
// the database only through the Places port, which `open` opens on the
// reader's connection for its load and on the write's transaction for the
// rest; the api hands it the pg driver.
export const placing = (input: Place, open: OpenPlaces): Write<Place & { circle: string }> => ({
  op,
  request: input,
  load: loading(input.project, open),
  state: async (tx) => {
    const places = open(tx)
    const { project, placed, by } = await places.load(input.project)
    if (!project) {
      throw refusal(`no project ${input.project}`)
    }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { project: project.id, lead: input.lead, members: input.members }, v: versions }, project.currency)!
    const next = evolve({ shares: new Map(), placed: new Map(placed ? [[placed.project, placed]] : []) }, e).placed.get(project.id) ?? null
    const refused = decide(rules, op, { project: project.id, archived: project.archived ? day(project.archived) : null })
    if (refused) {
      throw refusal(refused.refuse.reason, refused.refuse.fix)
    }
    await places.place(project.id, next)
    return { project: project.id, lead: next?.lead ?? null, members: next?.members ?? [], circle: project.circle }
  },
  payload: (v) => ({ ...v }),
})

// Sets projects' members, each item alone, as its label declares.
export async function place(items: readonly Place[], deps: Deps, open: OpenPlaces, o: { atomic?: boolean } = {}): Promise<Called<Place & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => placing(i, open)))
}
