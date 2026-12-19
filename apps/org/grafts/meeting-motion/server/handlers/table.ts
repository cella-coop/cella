import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { adding } from '@cella/org-meeting/api'
import { actions } from '@cella/org-meeting/models'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Put, Table } from '../../shared/models/tabled.ts'
import type { Open } from '../ports/index.ts'

const op = 'meeting:item:add' satisfies keyof typeof actions

// What tabling loads as its reader, before the write's transaction: the
// meeting, by the meeting feat's own load, and the motion, one not there,
// or one they cannot read, refused in the same words, so a refusal never
// tells that a motion exists.
const loading = (motion: string, meeting: ((db: Db) => Promise<void>) | undefined, open: Open) => async (db: Db): Promise<void> => {
  await meeting?.(db)
  if (!(await open(db).reads(motion))) {
    throw refusal(`no motion ${motion}`)
  }
}

// Tables a motion: an item added to the agenda, the meeting feat's, by
// its own load, evolve and append, titled as its member names it; then
// the command read as its domain event, `tabled`, which names no day,
// evolved from none, the item being new, and appended, in one
// transaction under one verdict, the feat's op. The feat's trigger and
// the seat guard on the op judge the item; the graft's trigger, that the
// motion exists and is one its member reads, as the notary settles it,
// the authority. The item never takes the motion's title, so neither it
// nor the entry carries a copy of it.
const tabling = (input: Table, actor: string, open: Open): Write<Put> => {
  const { motion, ...item } = input
  const w = adding(item)
  return {
    op,
    request: input,
    load: loading(motion, w.load, open),
    state: async (tx, proof, loaded) => {
      if (!item.title?.trim()) {
        throw refusal(`the item tabling ${motion} has no title`, 'name the item')
      }
      const added = await w.state(tx, proof, loaded)
      const e = event({ n: 0, op, actor, date: '', payload: { item: added.item, meeting: added.meeting, motion }, v: versions })!
      await open(tx).append(evolve(new Map(), e).get(added.item)!)
      return { ...added, motion }
    },
    payload: (v) => ({ ...w.payload(v), motion: v.motion }),
  }
}

// Tables motions, a call of them, atomic as the meeting feat's label
// declares: each motion tabled stands alone.
export async function table(items: readonly Table[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Put>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => tabling(i, deps.actor, open)))
}
