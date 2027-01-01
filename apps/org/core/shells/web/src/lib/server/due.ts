import type { Db, Deps, Done, Form } from '@cella/org-db'
import { scope } from '@cella/org-log/api'
import { action, reacting, slices } from './slices.ts'

// A form with nothing in it: a due write reads only its record's id.
const blank: Form = { get: () => '', all: () => [], file: () => null }

// The scope's write is signed by the notary, never by a device.
const unsigned: Deps['sign'] = async () => {
  throw new Error("the scope's own write is signed by the notary with its key in office, never by a device")
}

// The writes due, made as the scope (index.md, "Due writes"): for each
// slice listing a `due`, the ids it names, read on `db` as no reader,
// then the write its collection's pages run, an extension's where one
// replaces it, on each id, one write each, as the scope, the reactions
// to it in its transaction; `as` lends the scope's reads and its
// transaction. Each outcome, settled, refused or failed, is answered in
// the order made, and none stops the rest.
export async function sweep(db: Db, as: (actor: string) => Pick<Deps, 'db' | 'borrow'>): Promise<Done[]> {
  const address = await scope(db)
  if (!address) {
    return []
  }
  const out: Done[] = []
  for (const s of slices) {
    if (!s.due) {
      continue
    }
    const write = action(s.due.collection, s.due.write)
    if (!write) {
      throw new Error(`${s.name} is due to write ${s.due.write} of ${s.due.collection}, which no collection serves`)
    }
    for (const id of await s.due.ids(db)) {
      const deps = reacting({ ...as(address), actor: address, sign: unsigned, scope: true })
      try {
        out.push((await write.run(blank, deps, id)).done)
      } catch (e) {
        out.push({ op: write.op, state: 'failed', reason: e instanceof Error ? e.message : String(e), then: [] })
      }
    }
  }
  return out
}

// The server's sweep, as it starts and every minute after, one at a time,
// each write refused or failed logged and asked again at the next.
export function sweeping(db: Db, as: (actor: string) => Pick<Deps, 'db' | 'borrow'>, every = 60_000): () => void {
  let running = false
  const once = async () => {
    if (running) {
      return
    }
    running = true
    try {
      for (const d of await sweep(db, as)) {
        if (d.state !== 'settled') {
          console.warn(`due: ${d.op} ${d.state}: ${d.reason ?? ''}`)
        }
      }
    } catch (e) {
      console.warn(`due: the sweep failed: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      running = false
    }
  }
  void once()
  const timer = setInterval(() => void once(), every)
  timer.unref?.()
  return () => clearInterval(timer)
}
