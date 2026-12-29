import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { actions, heldFor, roles, type Place } from '../../shared/models/commands.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { held, rules } from '../../shared/models/rules.ts'
import type { OpenPlaces, Tenure } from '../ports/index.ts'
import { loading } from './project.ts'

const op = 'membership-project:project:place' satisfies keyof typeof actions

// What a placing's entry carries of the tenures it seated and ended, by
// core's keys, which core's fold (`circle.fold_tenures`) and circle's
// evolve read again.
export interface Tenures {
  ended: number[]
  seated: { seat: number; circle: string; member: string; role: string; held: string }[]
}

export type Placed = Place & { circle: string; tenures: Tenures }

// A project's members as its running tenures make them: its lead, the
// project lead role's holder, or none, and its members, the project
// member role's holders, in address order; null where none runs.
function placedOf(project: string, tenures: Tenure[]): Place | null {
  const lead = tenures.find((t) => t.role === roles.lead)?.member ?? null
  const members = tenures.filter((t) => t.role === roles.member).map((t) => t.member).sort()
  return lead === null && members.length === 0 ? null : { project, lead, members }
}

// One project's members, who leads it and who's on it, independent of who
// edits it: the lead replaced by the one named, or by no one, and the
// members replaced by the whole list named. It loads, decides, evolves
// and appends (architecture/code.md, "Handlers"), as expense's grafts do: the
// project, as its reader loads it before the write's transaction, one not
// there or one its actor cannot read refused there, and again with the
// running tenures of its two roles held for it and the first person
// named who is no active member in the write's transaction, a project
// not there refused before anything is written, each in the words of the
// graft's guard (`membership_project.places`); the command read as its
// domain event, `placed`, by the actor on the verdict date, and evolved
// on the project members the tenures make; judged by membership-project's
// rules over the project and the people named, in the rules' words, so
// one archived is refused though an empty placing seats no one; and
// seated by core's published tenure write: each running tenure evolve no
// longer holds ended on the verdict date, each it holds that none runs
// for seated from it in the project's circle, one still held left
// running. The guard judges it again as the notary settles it, the
// authority. The payload names the project's circle, which the guards
// read, and the tenures it seated and ended. It reaches the database
// only through the Places port, which `open` opens on the reader's
// connection for its load and on the write's transaction for the rest;
// the api hands it the pg driver.
export const placing = (input: Place, open: OpenPlaces): Write<Placed> => ({
  op,
  request: input,
  load: loading(input.project, open, words(held, { named: input.project })),
  state: async (tx) => {
    const places = open(tx)
    const named = [...(input.lead ? [input.lead] : []), ...input.members]
    const { project, tenures, inactive, by } = await places.load(input.project, named)
    if (!project) {
      const { reason, fix } = words(held, { named: input.project })
      throw refusal(reason, fix)
    }
    const placed = placedOf(project.id, tenures)
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { project: project.id, lead: input.lead, members: input.members }, v: versions }, project.currency)!
    const next = evolve({ shares: new Map(), placed: new Map(placed ? [[placed.project, placed]] : []) }, e).placed.get(project.id) ?? null
    const judged = { named: input.project, project: project.id, archived: project.archived ? day(project.archived) : null, inactive }
    const refused = decide(rules, op, judged)
    if (refused) {
      const { reason, fix } = words(refused, judged)
      throw refusal(reason, fix)
    }
    const wanted = [
      ...(next?.lead ? [{ member: next.lead, role: roles.lead as string }] : []),
      ...[...new Set(next?.members ?? [])].map((member) => ({ member, role: roles.member as string })),
    ]
    const same = (a: { member: string; role: string }, b: { member: string; role: string }) => a.member === b.member && a.role === b.role
    const done: Tenures = { ended: [], seated: [] }
    for (const t of tenures.filter((t) => !wanted.some((w) => same(w, t)))) {
      const seat = await places.unseat(t.circle, t.member, t.role, project.id)
      if (seat) {
        done.ended.push(seat)
      }
    }
    for (const w of wanted.filter((w) => !tenures.some((t) => same(w, t)))) {
      const seat = await places.seat(project.circle, w.member, w.role, project.id)
      done.seated.push({ seat, circle: project.circle, member: w.member, role: w.role, held: heldFor(project.id) })
    }
    return { project: project.id, lead: next?.lead ?? null, members: next?.members ?? [], circle: project.circle, tenures: done }
  },
  payload: (v) => ({ ...v }),
})

// Sets projects' members, each item alone, as its label declares.
export async function place(items: readonly Place[], deps: Deps, open: OpenPlaces, o: { atomic?: boolean } = {}): Promise<Called<Placed>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => placing(i, open)))
}
