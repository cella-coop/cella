import { ensue, heard, lent, type Command, type Called, type Done, type Form, type Refusal, type Upload } from '@cella/org-db'
import { about, scope } from '@cella/org-log/api'
import { operating } from '@cella/org-graft-circle-person/api'
import type { Fields, Plural } from './called.ts'
import { using } from './db.ts'
import { changed, watched } from './presence.ts'
import { answered, keyed, proof, relay, Run, type Ask } from './relay.ts'
import { reacting, registry } from './slices.ts'

// What a write's post is answered with: what the device is to sign, or
// the write's outcome with the status a plain HTTP answer would carry, a
// 4xx for a write refused or failed, so a form keeps what was typed; a
// save that is no write of the log's, as a theme kept in a cookie, names
// no outcome; a dry run names what it did not judge.
export type Answer = { sign: Ask } | { done?: Done; called?: Answered; dry?: Dried; status: number }

// What a plural call did, as a client is answered it (architecture/record-changes.md,
// "Plural calls"): each item that applied by its place in the call, each
// refused one by its place with its reason and fix, and the entry that
// logged the call, null where nothing applied; never an item's value.
export interface Answered {
  applied: number[]
  refused: Refusal[]
  entry: number | null
}

// A write that never reached a verdict, said as its answer.
export const failed = (status: number, reason: string, op: Done['op'] = 'none:none:none'): Answer => ({
  done: { op, state: 'failed', reason, then: [] },
  status,
})

// A form's fields as text, and the files it carries read whole; a file
// input left empty carries no file.
export async function fields(data: Fields): Promise<Form> {
  const files = new Map<string, Upload>()
  for (const [name, values] of data) {
    const file = values.find((v): v is File => typeof v !== 'string' && v.size > 0)
    if (file) {
      files.set(name, { name: file.name, type: file.type || 'application/octet-stream', bytes: new Uint8Array(await file.arrayBuffer()) })
    }
  }
  const all = (name: string) => (data.get(name) ?? []).flatMap((v) => (typeof v === 'string' ? [v] : []))
  return {
    get: (name) => all(name)[0] ?? '',
    all,
    file: (name) => files.get(name) ?? null,
  }
}

// Why a write failed, as the page may say it: what a form reader or a
// handler threw about its input, a plain Error, or a value Postgres could
// not take (SQLSTATE class 22). Anything else, a bug or the database's
// internals, is logged here and said generically.
export function reason(e: unknown): string {
  const code = (e as { code?: unknown }).code
  if (e instanceof Error && (typeof code === 'string' ? code.startsWith('22') : e.constructor === Error)) {
    return e.message
  }
  console.error(e)
  return 'the server could not take this write; its output says why'
}

// Who posts a write: the session's member and the device it signs by.
export interface Poster {
  actor: string
  device: string
}

// One write from a page: the write its collection's slices name, run as
// the signed-in member and signed by their device through the relay, with
// the reactions to it committed in its transaction, each an effect citing
// it, so the member signs the decision alone. A write past the relay's
// caps fails before it starts, a 429. The run holds no connection while it
// waits on the signature: its reads borrow one each, and its write one
// for its transaction once it is signed. The post that starts it, and the
// `prove` carrying the proof back, is answered with the run's next step:
// what the device is to sign, or the outcome. Once the write has
// committed, the plugins' effects hooked to what it settled run as the
// same member, each a write of its own their device signs through the
// same run, and are the outcome's `after`. A plural call, `Plural`, runs
// its command once with every item, the member signing it once, and is
// answered 200 where any item applied and 422 where none did, its
// `called` naming each item by its place (architecture/record-changes.md, "Plural
// calls"); a write that takes one item at a time refuses it, a 400. A
// write posted under an idempotency key, `Once`, runs once for its
// person: a repeat of the key with the same body starts no run and is
// answered by the first's, the signature it waits on or its outcome, and
// one with another body is refused 422 naming the key.
export async function perform(who: Poster | null, write: Command, data: Fields | Plural, id?: string, once?: Once): Promise<Answer> {
  if (!who) {
    return failed(401, 'sign in first', write.op)
  }
  const key = once ? keyed<Answer>(who.actor, once.key, once.body) : null
  if (key && 'other' in key) {
    return failed(422, `the Idempotency-Key ${once!.key} came with another command or body; post that one again, or this one under a new key`, write.op)
  }
  if (key && 'again' in key) {
    const run = await key.again
    return run ? step(run) : perform(who, write, data, id, once)
  }
  let begun: Run<Answer> | Answer | null = null
  try {
    begun = await begin(who, write, data, id)
  } finally {
    if (key) {
      key.first(begun instanceof Run ? begun : null)
    }
  }
  return begun instanceof Run ? step(begun) : begun!
}

// A command's idempotency key, as its post carries it, and the post's
// body made plain, its path with it, which a repeat must match.
export interface Once {
  key: string
  body: string
}

// Starts a write's run, or says why it cannot start.
async function begin(who: Poster, write: Command, data: Fields | Plural, id?: string): Promise<Run<Answer> | Answer> {
  const plural = data instanceof Map ? null : data
  if (plural && !write.call) {
    return failed(400, `${write.op} takes one item at a time: post its fields, not items`, write.op)
  }
  const form = plural ? null : await fields(data as Fields)
  const items = plural ? await Promise.all(plural.items.map(async (i) => ({ form: await fields(i.fields), id: i.id }))) : []
  const address = await using(who.actor, scope)
  // An agent's every write names its operator, as the notary asks
  // (architecture/agents.md, "Every agent has an operator"); a person's none.
  const operator = await using(who.actor, (db) => operating(db, who.actor))
  if (!address) {
    return failed(503, 'the database names no scope', write.op)
  }
  const started = relay(owner(who), { scope: address, actor: who.actor, device: who.device }, async (sign): Promise<Answer> => {
    const deps = reacting({ ...lent((fn) => using(who.actor, fn)), actor: who.actor, sign, ...(operator ? { operator } : {}) })
    const hearing = heard(deps)
    let done: Done
    let called: Answered | undefined
    try {
      if (plural) {
        const out = await write.call!(items, hearing.deps, plural.atomic)
        done = out.done
        called = placed(out.called, items.length)
      } else {
        done = (await write.run(form!, hearing.deps, id)).done
      }
    } catch (e) {
      return failed(400, reason(e), write.op)
    }
    const after = await ensue(registry, done, hearing.events(), deps)
    if (after.length) {
      done.after = after
    }
    if (done.state === 'settled' && watched()) {
      void told(who, done)
    }
    return { done, ...(called ? { called } : {}), status: done.state === 'refused' ? 422 : 200 }
  })
  return typeof started === 'string' ? failed(429, started, write.op) : started
}


// What a dry run names beside its outcome: each guard the notary
// registers for its op, which it never ran (architecture/shells.md, "User
// commands").
export interface Dried {
  unjudged: string[]
}

// A dry run of a write, a command's post with `?dry`: run as the
// signed-in member with no run of the relay's, so nothing is signed,
// its handler's state written in a transaction rolled back before the
// notary's submit (`dry` in `@cella/org-db`'s `Deps`), so nothing is
// logged, and nothing reacts to it. It is answered as the real call
// would be, 200 or 422, its `done` and `called` naming no entry, and
// `dry` naming each guard the notary registers for the op, by its
// function, which only the submit it never reached runs.
export async function rehearse(who: Poster | null, write: Command, data: Fields | Plural, id?: string): Promise<Answer> {
  if (!who) {
    return failed(401, 'sign in first', write.op)
  }
  const plural = data instanceof Map ? null : data
  if (plural && !write.call) {
    return failed(400, `${write.op} takes one item at a time: post its fields, not items`, write.op)
  }
  const deps = {
    ...lent((fn) => using(who.actor, fn)),
    actor: who.actor,
    sign: () => Promise.reject(new Error('a dry run signs nothing')),
    dry: { device: who.device },
  }
  let done: Done
  let called: Answered | undefined
  try {
    if (plural) {
      const items = await Promise.all(plural.items.map(async (i) => ({ form: await fields(i.fields), id: i.id })))
      const out = await write.call!(items, deps, plural.atomic)
      done = out.done
      called = { ...placed(out.called, items.length), entry: null }
    } else {
      done = (await write.run(await fields(data as Fields), deps, id)).done
    }
  } catch (e) {
    return failed(400, reason(e), write.op)
  }
  const unlogged: Done = { ...done }
  delete unlogged.entry
  const unjudged = await using(who.actor, async (db) => (await db.query<{ fn: string }>('SELECT fn::oid::regproc::text AS fn FROM cella.guard WHERE op = $1 ORDER BY 1', [write.op])).rows.map((r) => r.fn))
  return { done: unlogged, ...(called ? { called } : {}), dry: { unjudged }, status: done.state === 'refused' ? 422 : 200 }
}

// A call's outcome as its client is answered it: the places of the items
// that applied, every one not refused where the call logged an entry and
// none where it did not, and each refused item with its reason and fix.
const placed = (c: Called<unknown>, n: number): Answered => ({
  applied: c.entry === null ? [] : Array.from({ length: n }, (_, place) => place).filter((place) => !c.refused.some((r) => r.item === place)),
  refused: c.refused,
  entry: c.entry,
})

// The entries a settled write appended, its own, its effects' and those
// of the plugins' effects after it, but an effect forgone, which changed
// nothing.
const appended = (d: Done): number[] => [...(d.state === 'settled' && d.entry !== undefined ? [d.entry] : []), ...d.then.flatMap(appended), ...(d.after ?? []).flatMap(appended)]

// Tells every open page of a record a settled write is
// about, as the log names them (`about`), that it changed: the log is
// what says what a write touched, never the page that posted it. After
// the write's transaction, so a page reading again reads it; a failure
// to tell is the server's output's, never the write's.
async function told(who: Poster, done: Done) {
  try {
    const ids = await using(who.actor, (db) => about(db, appended(done)))
    changed(ids)
  } catch (e) {
    console.error(e)
  }
}

// Who may answer a run a session started.
export const owner = (who: Poster) => `${who.actor} ${who.device}`

// A proof the browser posts back to the run it answers, which goes on to
// its next step; a run that is not the poster's, or is over, is gone.
export async function relayed(owner: string, id: string, text: string): Promise<Answer> {
  const run = answered(id, owner)
  const p = proof(text)
  if (!run || !p) {
    return failed(409, 'this write is over, or is not yours to sign')
  }
  run.give(p)
  return step(run as Parameters<typeof step<Answer>>[0])
}

// What a post is answered with: the signature the run asks for, or its
// outcome.
export async function step<R>(run: { now(): Promise<{ ask: Ask } | { result: R } | { error: unknown }> }): Promise<R | { sign: Ask }> {
  const s = await run.now()
  if ('ask' in s) {
    return { sign: s.ask }
  }
  if ('error' in s) {
    throw s.error
  }
  return s.result
}
