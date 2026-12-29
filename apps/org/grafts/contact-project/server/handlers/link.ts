import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { actions, type Link } from '../../shared/models/commands.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'

const op = 'contact-project:project:link' satisfies keyof typeof actions

// What a link loads as its reader, before the write's transaction: its
// project and its contact, each not there, or one they cannot read, refused
// in the same words as the graft's trigger refuses one not there, so a
// refusal never tells that either exists.
const loading = (input: Link, open: Open) => async (db: Db): Promise<void> => {
  const ends = await open(db).ends(input.project, input.contact)
  if (!ends.project) {
    throw refusal(`no project ${input.project}`)
  }
  if (!ends.contact) {
    throw refusal(`no contact ${input.contact}`)
  }
}

// One project's link to the contact it is for; linking again moves it.
// It loads, evolves and appends (architecture/code.md, "Handlers"), as
// expense's grafts do: the project and its commission loaded, a project
// not there refused before anything is written, in the words of the
// graft's trigger; the command read as its domain event, `commissioned`,
// by the actor on the verdict date, and evolved on the commission loaded;
// and the commission evolve leaves appended. Contact-project declares no
// rules: its trigger refuses a contact that does not exist or is no
// client as the notary settles the write, the authority. The payload
// names the project's circle, which the guard reads the manage-project
// mandate's scope against. It reaches the database only through the
// Commissions port, which `open` opens on the reader's connection for the
// ends and on the write's transaction for the rest; the api hands it the
// pg driver.
export const linking = (input: Link, open: Open): Write<Link & { circle?: string }> => ({
  op,
  request: input,
  load: loading(input, open),
  state: async (tx) => {
    const commissions = open(tx)
    const { project, commissioned, by } = await commissions.load(input.project)
    if (!project) {
      throw refusal(`no project ${input.project}`)
    }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { project: project.id, contact: input.contact }, v: versions })!
    const next = evolve(new Map(commissioned ? [[commissioned.project, commissioned]] : []), e).get(project.id)!
    await commissions.append(next)
    return { ...next, circle: project.circle }
  },
  payload: (v) => ({ ...v }),
})

// Links projects to the contacts they are for, each item alone, as its
// label declares; a project named twice in a call ends linked as its
// later item says.
export async function link(items: readonly Link[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Link & { circle?: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => linking(i, open)))
}
