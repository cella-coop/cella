import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { adding } from '@cella/org-meeting/api'
import { actions } from '@cella/org-meeting/models'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Put, Table } from '../../shared/models/tabled.ts'
import type { Open } from '../ports/index.ts'

const op = 'meeting:item:add' satisfies keyof typeof actions

// Tables a motion: an item added to the agenda, the meeting feat's, by
// its own load, evolve and append, titled as the motion unless it is
// given a title of its own; then the command read as its domain event,
// `tabled`, which names no day, evolved from none, the item
// being new, and appended, in one transaction under one verdict, the
// feat's op. The feat's trigger and the seat guard on the op judge the
// item; the graft's trigger, that the motion exists and is one its
// member reads, as the notary settles it, the authority. The title is
// read as the member reads it, never as the write's transaction does,
// which sees every circle.
const tabling = (input: Table, actor: string, open: Open): Write<Put> => {
  const { motion, ...item } = input
  const w = adding(item)
  return {
    op,
    request: input,
    state: async (tx, proof) => {
      const port = open(tx)
      const title = await port.title(motion)
      const added = await adding({ ...item, title: item.title || (title ?? motion) }).state(tx, proof)
      const e = event({ n: 0, op, actor, date: '', payload: { item: added.item, meeting: added.meeting, motion }, v: versions })!
      await port.append(evolve(new Map(), e).get(added.item)!)
      return { ...added, motion }
    },
    // An item titled as the motion keeps the blank title its member signed,
    // and carries the one it took as `named`, which the meeting feat's
    // fold reads.
    payload: (v) => ({ ...w.payload(v), ...(item.title ? {} : { title: item.title, named: v.title }), motion: v.motion }),
  }
}

// Tables motions, a call of them, atomic as the meeting feat's label
// declares: each motion tabled stands alone.
export async function table(items: readonly Table[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Put>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => tabling(i, deps.actor, open)))
}
