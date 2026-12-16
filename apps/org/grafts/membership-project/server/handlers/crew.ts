import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions, type Crew } from '../../shared/models/actions.ts'
import type { OpenCrews } from '../ports/index.ts'

const op = 'membership-project:project:crew' satisfies keyof typeof actions

// One project's crew, who leads it and who's on it, independent of who
// edits it: the lead replaced by the one named, or by no one, and the
// members replaced by the whole list named. A project that does not
// exist is refused before anything is written, in the words of the
// graft's guard (`membership_project.crews`), which also refuses one
// archived, an empty crew writing no row; its trigger refuses one not an
// active member. The payload names the project's circle, which the guards
// read. It reaches the database only through the Crews port, which `open`
// opens on the write's transaction; the api hands it the pg driver.
export const crewing = (input: Crew, open: OpenCrews): Write<Crew & { circle: string }> => ({
  op,
  request: input,
  state: async (tx) => {
    const crews = open(tx)
    const circle = await crews.circle(input.project)
    if (!circle) {
      throw refusal(`no project ${input.project}`)
    }
    await crews.crew(input)
    return { ...input, circle }
  },
  payload: (v) => ({ ...v }),
})

// Sets projects' crews, each item alone, as its label declares.
export async function crew(items: readonly Crew[], deps: Deps, open: OpenCrews, o: { atomic?: boolean } = {}): Promise<Called<Crew & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => crewing(i, open)))
}
