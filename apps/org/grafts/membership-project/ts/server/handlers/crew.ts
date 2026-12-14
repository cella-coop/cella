import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions, Crew } from '../../shared/models/actions.ts'
import type { OpenCrews } from '../ports/index.ts'

const op = 'membership-project:project:crew' satisfies keyof typeof actions

// Sets who leads a project and who's on it, its lead and its members,
// independent of who edits it: the lead replaced by the one named, or by
// no one, and the members replaced by the whole list named. A project
// that does not exist is refused before anything is written, in the
// words of the graft's guard (`membership_project.crews`), which also
// refuses one archived, an empty crew writing no row; its trigger
// refuses one not an active member. The payload names the project's
// circle, which the guards read. It reaches the database only through
// the Crews port, which `open` opens on the write's transaction; the api
// hands it the pg driver.
export async function crew(input: Crew, deps: Deps, open: OpenCrews): Promise<Outcome<(typeof actions)[typeof op], Crew & { circle: string }>> {
  return write(deps, {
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
}
