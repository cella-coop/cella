import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide } from '@cella/org-models'
import { actions, type Crew } from '../../shared/models/actions.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { OpenCrews } from '../ports/index.ts'

const op = 'membership-project:project:crew' satisfies keyof typeof actions

// One project's crew, who leads it and who's on it, independent of who
// edits it: the lead replaced by the one named, or by no one, and the
// members replaced by the whole list named. It loads, decides, evolves
// and appends (architecture.md, "Handlers"), as expense's grafts do: the
// project and its crew loaded, a project not there refused before
// anything is written, in the words of the graft's guard
// (`membership_project.crews`); the command read as its domain event,
// `crewed`, by the actor on the verdict date, and evolved on the crew
// loaded; judged by membership-project's rules over the project, in the
// rule's words, so one archived is refused though an empty crew writes no
// row; and appended. The guard judges it again as the notary settles it,
// the authority, and the trigger refuses one not an active member. The
// payload names the project's circle, which the guards read. It reaches
// the database only through the Crews port, which `open` opens on the
// write's transaction; the api hands it the pg driver.
export const crewing = (input: Crew, open: OpenCrews): Write<Crew & { circle: string }> => ({
  op,
  request: input,
  state: async (tx) => {
    const crews = open(tx)
    const { project, crewed, by } = await crews.load(input.project)
    if (!project) {
      throw refusal(`no project ${input.project}`)
    }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { project: project.id, lead: input.lead, members: input.members }, v: versions }, project.currency)!
    const next = evolve({ shares: new Map(), crews: new Map(crewed ? [[crewed.project, crewed]] : []) }, e).crews.get(project.id) ?? null
    const refused = decide(rules, op, { project: project.id, archived: project.archived ? day(project.archived) : null })
    if (refused) {
      throw refusal(refused.refuse.reason, refused.refuse.fix)
    }
    await crews.crew(project.id, next)
    return { project: project.id, lead: next?.lead ?? null, members: next?.members ?? [], circle: project.circle }
  },
  payload: (v) => ({ ...v }),
})

// Sets projects' crews, each item alone, as its label declares.
export async function crew(items: readonly Crew[], deps: Deps, open: OpenCrews, o: { atomic?: boolean } = {}): Promise<Called<Crew & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => crewing(i, open)))
}
