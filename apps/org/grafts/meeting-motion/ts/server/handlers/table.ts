import type { Refused, Settled } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import { adding } from '@cella/org-meeting/api'
import type { Put, Table } from '../../shared/models/tabled.ts'
import type { Open } from '../ports/index.ts'

// Tables a motion: an item added to the agenda, the meeting feat's,
// titled as the motion unless it is given a title of its own, and the
// motion it tables, in one transaction under one verdict, the feat's
// op. The feat's trigger and the seat guard on the op judge the item; the
// graft's trigger, that the motion exists and is one its member reads.
// The title is read as the member reads it, never as the write's
// transaction does, which sees every circle.
export async function table(input: Table, deps: Deps, open: Open): Promise<Settled<Put> | Refused> {
  const { motion, ...item } = input
  const w = adding(item)
  return write(deps, {
    op: w.op,
    request: input,
    state: async (tx, proof) => {
      const port = open(tx)
      const title = await port.title(motion)
      const added = await adding({ ...item, title: item.title || (title ?? motion) }).state(tx, proof)
      await port.tabled(added.item, added.meeting, motion)
      return { ...added, motion }
    },
    // An item titled as the motion keeps the blank title its member signed,
    // and carries the one it took as `named`, which the meeting feat's
    // fold reads.
    payload: (v) => ({ ...w.payload(v), ...(item.title ? {} : { title: item.title, named: v.title }), motion: v.motion }),
  })
}
