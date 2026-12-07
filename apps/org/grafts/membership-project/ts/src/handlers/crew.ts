import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions, Crew } from '../models/actions.ts'

const op = 'membership-project:project:crew' satisfies keyof typeof actions

// Sets who leads a project and who's on it, its lead and its members,
// independent of who edits it: the lead replaced by the one named, or by
// no one, and the members replaced by the whole list named. A project
// that does not exist is refused before anything is written, in the
// words of the graft's guard (`membership_project.crews`), which also
// refuses one archived, an empty crew writing no row; its trigger
// refuses one not an active member. The payload names the project's
// circle, which the guards read.
export async function crew(input: Crew, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Crew & { circle: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM project.project WHERE id = $1', [input.project])
      if (!rows[0]) {
        throw refusal(`no project ${input.project}`)
      }
      await tx.query('DELETE FROM membership_project.lead WHERE project = $1', [input.project])
      if (input.lead) {
        await tx.query('INSERT INTO membership_project.lead (project, member) VALUES ($1, $2)', [input.project, input.lead])
      }
      await tx.query('DELETE FROM membership_project.member WHERE project = $1', [input.project])
      for (const member of input.members) {
        await tx.query('INSERT INTO membership_project.member (project, member) VALUES ($1, $2)', [input.project, member])
      }
      return { ...input, circle: rows[0].circle }
    },
    payload: (v) => ({ ...v }),
  })
}
