import type { Command, Permission, Refused, Settled } from '@cella/org-commands'
import { plain, type Proof, type Signer } from '@cella/org-sign'
import { declared, done, forgone, outcomes, type Command as Served, type Done, type Form, type FormFields } from './slice.ts'
import { needed } from './plugin.ts'

export * from './slice.ts'
export * from './import.ts'
export * from './read.ts'
export * from './schema.ts'
export * from './query.ts'
export * from './plugin.ts'
export * from './rules.ts'
export * from './conformance.ts'
export * from './lifecycle.ts'
export * from './money.ts'
export * from './flag.ts'

// The one thing a handler needs of a connection; a `pg` Client or pool
// client fits it.
export interface Db {
  query<R = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: R[]; rowCount: number | null }>
}

// Lends one connection, inside a transaction of its own, for as long as
// `fn` runs: committed when it returns, rolled back when it throws.
export type Borrow = <T>(fn: (db: Db) => Promise<T>) => Promise<T>

// A pool a server borrows from, as a `pg` Pool is one.
export interface Pool {
  connect(): Promise<Db & { release(e?: Error): void }>
}

// A server's borrows from `pool`, each as `role` reading for `actor`, the
// signed-in person, or for no one: the transaction sets both for itself
// alone before `fn`'s first query, so every row-level policy reads as
// them, and both clear themselves as it commits or rolls back. A
// connection goes back reading as no one with no reset, even after a
// borrow that threw; one whose rollback fails is closed.
export function lending(pool: Pool, role: string) {
  return async <T>(actor: string | null, fn: (db: Db) => Promise<T>): Promise<T> => {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(`SELECT set_config('role', $1, true), set_config('cella.actor', $2, true)`, [role, actor ?? ''])
      const value = await fn(client)
      await client.query('COMMIT')
      client.release()
      return value
    } catch (e) {
      await client.query('ROLLBACK').then(
        () => client.release(),
        (r: Error) => client.release(r),
      )
      throw e
    }
  }
}

// A transaction on one connection held throughout, as a test holds one,
// lent as a server's borrow lends one.
export const holding =
  (db: Db): Borrow =>
  async (fn) => {
    await db.query('BEGIN')
    try {
      const value = await fn(db)
      await db.query('COMMIT')
      return value
    } catch (e) {
      await db.query('ROLLBACK')
      throw e
    }
  }

export interface Deps {
  // What a handler reads on before its write, as the actor reads, under
  // every row-level policy they read by: a write's load runs on it.
  // Nothing read here binds the write: its guards read again inside its
  // transaction.
  db: Db
  // Lends the connection a write's transaction runs on, once it is
  // signed; left out, as by a test holding one connection throughout, the
  // transaction runs on `db`.
  borrow?: Borrow
  // The member the write is for.
  actor: string
  // Signs the write's request as the actor's device; the notary checks it.
  sign: Signer
  // The reactions to a write of `op`, every slice's, each run with the
  // write's request: the shell's, which `write` runs in the write's
  // transaction after its verdict, so each write they make is an effect
  // citing it. Left out, as by a test of one slice, nothing reacts.
  react?: (op: Permission, request: unknown, deps: Deps) => Promise<Done[]>
  // Set while a write's transaction is open, for the reactions to it: a
  // write made under it is an effect, not a decision of its own.
  effect?: Effect
  // The entry a plugin's effect follows, set while it runs one of its
  // owner's writes in a transaction of its own: `write` names it in the
  // request the actor signs and in the payload the log commits to,
  // `$cause`, which the notary holds equal to the signed request's, so the
  // entry's form says what caused it (architecture/plugins.md, "How a plugin
  // acts").
  cause?: number
  // Hears each entry a write settles, the decision's and each effect's in
  // its transaction, with its op and request, however deep the effect,
  // whether or not anything may react to it further: `heard` in
  // plugin.ts listens, for the plugins' effects after the write commits.
  hear?: (op: Permission, request: unknown, entry: number) => void
  // The operator of an actor who is an agent, `person:<address>`,
  // `role:<id>` or `circle:<id>`: every payload the write logs names it,
  // `operator`, the decision's and each effect's, and the notary refuses
  // an agent's that names none or another (architecture/agents.md, "Every agent
  // has an operator"). Left out for a person.
  operator?: string
  // Set for a dry run (architecture/shells.md, "User commands"): each write
  // loads as its reader, as a real write does, then runs its state in a
  // transaction `cella.begin` opens as `device`, the session's, and rolls
  // it back before `cella.submit`, so nothing is signed or appended and
  // no guard of the notary's runs; one that would apply settles as entry
  // `DRY`, and nothing reacts to it. `judged`, each item is opened by
  // `cella.item` and judged by `cella.judge` after its state, so every
  // guard of the notary's runs on what it would leave before the
  // rollback, as a record's page judges a verdict before it draws it
  // (architecture/code.md, "Immediate intent").
  dry?: { device: string; judged?: boolean }
  // Set for the scope's own write, the one no person signs
  // (notary/index.md, "The scope's own action"): `actor` is the scope's
  // address, `sign` is never asked, and `write` begins it with
  // `cella.begin_as_scope`, which signs it with the key in office.
  scope?: boolean
}

// The entry a dry run's write that would apply names: none, since the
// log numbers its first entry 1.
export const DRY = 0

// Where an effect is written: the transaction of the decision it follows,
// the entry it cites, how many effects from its decision that entry is,
// and the decision's proof, which names the device that signed it.
export interface Effect {
  tx: Db
  cause: number
  depth: number
  proof: Proof
}

export interface Write<T, L = void> {
  op: Permission
  // What the member asks for, which their device signs.
  request: unknown
  // What the write decides on, loaded as its reader before its
  // transaction (architecture/code.md, "Handlers"): on `Deps.db`, under every
  // row-level policy the actor reads by, never on the write's transaction,
  // which reads the whole. A record its reader cannot read loads as none,
  // and the load refuses it as a missing one, in the same words. It runs
  // again on each retry; an effect's runs in its decision's transaction.
  load?: (db: Db) => Promise<L>
  // The state change, inside the transaction, before the verdict; `proof`
  // names the device that signed, `loaded` what `load` read.
  state: (tx: Db, proof: Proof, loaded: L) => Promise<T>
  // What the log commits to; it holds a digest of this, never the payload.
  payload: (value: T) => Record<string, unknown>
}

// A personal value in a payload: the notary commits to it, under a fresh
// salt, and keeps the value in the vault, never in the log. `field` is a
// column registered in `cella.personal`, as `schema.table.column`;
// `subject` whose it is, by their address or id. A null is no personal
// data and stays null, so a field a write clears folds as null.
export const personal = (field: string, subject: string, value: unknown) =>
  value === null || value === undefined ? null : { $personal: { field, subject, value } }

// An erasure in a payload: the notary erases the subject's personal data
// of the classes named, or of every class, as it settles.
export const erasure = (subject: string, classes?: string[]) => ({ $erase: classes ? { subject, classes } : { subject } })

// SQLSTATE triggered_action_exception: a guard, a feat's trigger or the
// notary's signature check refused.
const REFUSED = '09000'

const code = (e: unknown) => (e as { code?: string }).code

// A write refused by its own handler, thrown from its `state`: the record
// it concerns is not there, so it has no circle to name, and the feat says
// so in its own words, as its guard would, before any payload is built.
// The write's transaction rolls back and `write` returns it refused with
// `reason`, an effect forgone with it.
// A rule's refusal keeps its reason and its fix apart, as a call's result
// names them; its message is the two together.
export function refusal(reason: string, fix?: string): Error {
  return Object.assign(new Error(fix ? `${reason}. ${fix}` : reason), { code: REFUSED, reason, fix: fix ?? null })
}

// A write's load, run on `db`: what it read, or the refusal it threw, which
// its state throws in its place, so an item refused by its load is refused
// at its place in a call as one its state refused.
type Loaded<L> = { loaded: L } | { refused: unknown }

async function loading<T, L>(db: Db, w: Write<T, L>): Promise<Loaded<L>> {
  try {
    return { loaded: w.load ? await w.load(db) : (undefined as L) }
  } catch (e) {
    if (code(e) !== REFUSED) {
      throw e
    }
    return { refused: e }
  }
}

// A call's writes, each loaded in turn as its reader, before any
// transaction, so no item's load sees what another wrote.
async function loadings<T, L>(db: Db, writes: readonly Write<T, L>[]): Promise<Loaded<L>[]> {
  const loaded: Loaded<L>[] = []
  for (const w of writes) {
    loaded.push(await loading(db, w))
  }
  return loaded
}

// A write's state, handed what its load read, or its load's refusal.
function stating<T, L>(w: Write<T, L>, l: Loaded<L>, tx: Db, proof: Proof): Promise<T> {
  if ('refused' in l) {
    throw l.refused
  }
  return w.state(tx, proof, l.loaded)
}

// What a server lends a write from `using`: reads that borrow a
// connection for each statement alone, and a connection for each
// transaction, so a write waiting on its signer holds none.
export function lent(using: Borrow): Pick<Deps, 'db' | 'borrow'> {
  return {
    db: { query: <R>(text: string, values?: unknown[]) => using((db) => db.query<R>(text, values)) },
    borrow: using,
  }
}

// SQLSTATEs deadlock_detected and serialization_failure: Postgres rolled
// the transaction back whole, so it may run again.
const AGAIN = new Set(['40P01', '40001'])
const TRIES = 3

// Runs a write's transaction, and again, up to three times in all, after a
// short jittered pause, where Postgres rolled it back for a deadlock or a
// serialization failure. Safe: the request is signed once, before, and
// the same proof is submitted again; a rolled-back attempt appended
// nothing to the log, its verdict, receipt and effects undone with it, so
// nothing posts twice and nothing is signed twice. A handler's state
// writes the database alone, so running it again redoes nothing outside
// it. An effect is never retried alone: its error rolls back its
// decision, which is retried whole.
async function retrying<T>(attempt: () => Promise<T>): Promise<T> {
  for (let n = 1; ; n++) {
    try {
      return await attempt()
    } catch (e) {
      if (!AGAIN.has(code(e) ?? '') || n >= TRIES) {
        throw e
      }
      await new Promise((r) => setTimeout(r, 10 * n + Math.random() * 40))
    }
  }
}

// One write, one transaction: signed first, as the member's device does
// before sending, with no connection held, then its load, as its reader,
// a refusal there refusing it before any transaction, then the
// transaction of a connection borrowed for it alone, begun with
// `cella.begin`, then the state change, then `cella.submit`, then its effects, then the borrow
// commits, retried whole where Postgres rolled it back for a deadlock
// (`retrying`). A state table takes rows only in a begun transaction, and one
// commits only with its verdict. A refusal raises inside submit, so the
// borrow rolls the state and the verdict back together and the refusal
// uses no verdict number. Inside a write's transaction (`deps.effect`), a
// write is an effect of it instead, which no one signs (`effect`).
export async function write<T, L = void>(deps: Deps, w: Write<T, L>): Promise<Settled<T> | Refused> {
  if (deps.effect) {
    return effect(deps, deps.effect, w)
  }
  const borrow = deps.borrow ?? holding(deps.db)
  try {
    if (deps.dry) {
      const { device, judged } = deps.dry
      const l = await loading(deps.db, w)
      return await rehearsed(borrow, deps.actor, w.op, device, (db, proof) =>
        judged ? judging(db, w, l, proof, (v) => operated(kept(w.payload(v), deps.cause), deps.operator)) : stating(w, l, db, proof),
      )
    }
    const request = plain(caused(w.request, deps.cause))
    const proof = deps.scope ? null : await deps.sign(w.op, request)
    const logged: Write<T, L> = { ...w, payload: (v) => operated(kept(w.payload(v), deps.cause), deps.operator) }
    return await retrying(async () => {
      const l = await loading(deps.db, w)
      if ('refused' in l) {
        throw l.refused
      }
      return borrow((db) => transact(db, deps, logged, l, request, proof))
    })
  } catch (e) {
    if (e instanceof Rehearsed) {
      return { state: 'settled', entry: DRY, value: e.value as T }
    }
    if (code(e) !== REFUSED) {
      throw e
    }
    // A refusal is numbered by the last verdict it was judged after.
    const { rows } = await borrow((db) => db.query<{ n: string }>('SELECT n FROM cella.head'))
    const out: Refused = { state: 'refused', verdict: Number(rows[0].n), reason: (e as Error).message }
    apart.set(out, refused(0, e))
    return out
  }
}

// What a dry run's state returned, carried out of the transaction that
// rolled it back.
class Rehearsed extends Error {
  readonly value: unknown
  constructor(value: unknown) {
    super('a dry run, rolled back')
    this.value = value
  }
}

// A dry run's state (`Deps.dry`) in a transaction borrowed for it alone,
// reading as `actor` and opened by `cella.rehearse` as `device`, so its
// state tables take its rows and a slice's trigger judges them, read as
// its reader, since no one signed it; then rolled back, what the state
// returned thrown out as `Rehearsed`, before any `cella.submit`: nothing
// is signed or appended, and no guard of the notary's runs. A refusal the
// state raises rolls back with it and is thrown as it was.
async function rehearsed<R>(borrow: Borrow, actor: string, op: Permission, device: string, state: (db: Db, proof: Proof) => Promise<R>): Promise<never> {
  const proof: Proof = { device, salt: '', nonce: '', sig: '' }
  return retrying(() =>
    borrow(async (db) => {
      await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
      await db.query(`SELECT cella.rehearse($1, $2, decode($3, 'hex'))`, [op, actor, device])
      const value = await state(db, proof)
      await db.query('SET CONSTRAINTS ALL IMMEDIATE')
      throw new Rehearsed(value)
    }),
  )
}

// A judged dry run's one write, as a call's item is judged: opened by
// `cella.item` first in a savepoint of its own, its state, its deferred
// checks made immediate, then `cella.judge` on the payload the real write
// would log, so every guard of the notary's runs on what it leaves. A
// refusal raises with the guard's reason, and the dry run's rollback
// takes the savepoint with it.
async function judging<T, L>(db: Db, w: Write<T, L>, l: Loaded<L>, proof: Proof, payload: (v: T) => unknown): Promise<T> {
  await db.query('SAVEPOINT cella_item')
  await db.query('SELECT cella.item(0)')
  await db.query('SET CONSTRAINTS ALL DEFERRED')
  const value = await stating(w, l, db, proof)
  await db.query('SET CONSTRAINTS ALL IMMEDIATE')
  await db.query('SELECT cella.judge($1)', [payload(value)])
  await db.query('RELEASE SAVEPOINT cella_item')
  return value
}

// A request naming the entry a plugin's effect follows, beside what it
// asks; one that is no plain object, as an array or bytes, is carried
// under `request`. Only the registry names a cause: a request that
// carries a `$cause` of its own, any object but a list or bytes, a class
// instance among them, is refused before it is signed, so none names a
// cause of its choosing.
function caused(request: unknown, cause: number | undefined): unknown {
  const keyed = request !== null && typeof request === 'object' && !Array.isArray(request) && !(request instanceof Uint8Array)
  if (keyed && Object.hasOwn(request, '$cause')) {
    throw new Error('the request carries a $cause of its own; only the registry names the entry a write follows')
  }
  const proto = keyed ? Object.getPrototypeOf(request) : undefined
  const object = keyed && (proto === Object.prototype || proto === null)
  if (cause === undefined) {
    return request
  }
  return object ? { ...(request as object), $cause: cause } : { request, $cause: cause }
}

// The payload a write logs. A plugin's names the entry it follows at its
// top level, `$cause`, as its signed request does: the vault keeps it as
// it is, under the entry's hash, and the notary refuses a payload whose
// `$cause` is not the signed request's. A payload naming a `$cause` of
// its own is refused, as is a plugin's that is no plain object, which
// could not keep one.
function kept(payload: Record<string, unknown>, cause: number | undefined): Record<string, unknown> {
  const keyed = payload !== null && typeof payload === 'object' && !Array.isArray(payload) && !(payload instanceof Uint8Array)
  if (keyed && Object.hasOwn(payload, '$cause')) {
    throw new Error('the payload carries a $cause of its own; only the registry names the entry a write follows')
  }
  if (cause === undefined) {
    return payload
  }
  const proto = keyed ? Object.getPrototypeOf(payload) : undefined
  if (!keyed || (proto !== Object.prototype && proto !== null)) {
    throw new Error("a plugin's write logs a payload that is no object, so the log could not keep what caused it")
  }
  return { ...payload, $cause: cause }
}

// The payload an agent's write logs, naming its operator; a person's as
// it is. A payload naming an `operator` of its own is refused, so none
// names one of its choosing.
function operated(payload: Record<string, unknown>, operator: string | undefined): Record<string, unknown> {
  const keyed = payload !== null && typeof payload === 'object' && !Array.isArray(payload) && !(payload instanceof Uint8Array)
  if (keyed && Object.hasOwn(payload, 'operator')) {
    throw new Error('the payload carries an operator of its own; only the write names an agent\'s operator')
  }
  if (operator === undefined) {
    return payload
  }
  if (!keyed) {
    throw new Error("an agent's write logs a payload that is no object, so the log could not name its operator")
  }
  return { ...payload, operator }
}

// Begins a write signed by the actor's device with `cella.begin`, or the
// scope's own, which `signed` is null for, with `cella.begin_as_scope`,
// which signs the request with the key in office and returns the
// envelope `cella.submit` takes, its proof.
async function beginning(db: Db, op: Permission, actor: string, request: unknown, signed: Proof | null): Promise<Proof> {
  if (signed) {
    await db.query('SELECT cella.begin($1, $2, $3)', [op, actor, { request, ...signed }])
    return signed
  }
  const { rows } = await db.query<{ envelope: Proof }>('SELECT cella.begin_as_scope($1, $2) AS envelope', [op, request])
  const { device, salt, nonce, sig } = rows[0].envelope
  return { device, salt, nonce, sig }
}

async function transact<T, L>(db: Db, deps: Deps, w: Write<T, L>, l: Loaded<L>, request: unknown, signed: Proof | null): Promise<Settled<T>> {
  const { actor } = deps
  // The transaction reads as the actor, and as a write's once `begin` has
  // checked its signature: its state change sees the whole state, as the
  // guards do.
  await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
  const proof = await beginning(db, w.op, actor, request, signed)
  const value = await stating(w, l, db, proof)
  // Deferred checks, such as an entry balancing, refuse before the
  // verdict rather than at commit, after it.
  await db.query('SET CONSTRAINTS ALL IMMEDIATE')
  const { rows } = await db.query<{ verdict: string }>(
    'SELECT verdict FROM cella.submit($1, $2, $3, $4)',
    [w.op, w.payload(value), actor, { request, ...proof }],
  )
  const entry = Number(rows[0].verdict)
  const then = await reacting(deps, w.op, request, { tx: db, cause: entry, depth: 0, proof })
  // A decision stands only with the effects it requires: one refused
  // refuses it whole, as a guard would.
  const lost = await lacking(db, w.op, then)
  if (lost) {
    throw Object.assign(new Error(`${w.op} needs ${lost.op}, which was refused: ${lost.reason}`), { code: REFUSED })
  }
  const settled: Settled<T> = { state: 'settled', entry, value }
  outcomes.set(settled, then)
  return settled
}

// What a call of items did (architecture/record-changes.md, "Plural calls"): the values
// of the items that applied, in the call's order; each refused item by
// its place, with its reason and fix; and the entry that logged the call,
// null where nothing applied.
export interface Called<T> {
  applied: T[]
  refused: Refusal[]
  entry: number | null
}

export interface Refusal {
  item: number
  reason: string
  fix: string | null
}

// A refused item's reason and fix: a handler's refusal keeps them apart,
// a guard's or a trigger's is its reason alone.
function refused(item: number, e: unknown): Refusal {
  const r = e as Error & { reason?: string; fix?: string | null }
  return { item, reason: r.reason ?? r.message, fix: r.fix ?? null }
}

// Whether a call of a command is atomic, by its label: as declared, or
// as its caller asks where the label leaves it to them, all or nothing
// where they do not.
export function atomic(label: Command, asked?: boolean): boolean {
  const declared = label.atomic ?? true
  if (declared === 'caller') {
    return asked ?? true
  }
  if (asked !== undefined && asked !== declared) {
    throw new Error(`a call asks to be ${asked ? 'atomic' : 'item by item'}, and its command declares atomic ${declared}, not its caller's choice`)
  }
  return declared
}

// A call of one's outcome, as `write` gave it, for `single`, and a
// refused write's reason and fix, apart.
const alone = new WeakMap<object, Settled<unknown> | Refused>()
const apart = new WeakMap<Refused, Refusal>()

// A call of items, each a write of `op`, as one entry signed once. None
// writes nothing; one is `write`; several are signed together, then
// loaded item by item as their reader, before the transaction, so no
// item's load sees what another wrote, then run item by item in one
// transaction, each in its own savepoint: opened by
// `cella.item`, its state, then judged by `cella.judge`. A refused item
// rolls back to its savepoint; where every item was, or the call is
// atomic and any was, the transaction rolls back and the call is no
// entry; otherwise `cella.submit` settles the call once, and the
// reactions to it run once, with the applied items' requests. Where
// `submit` or a required reaction refuses, the call is no entry either.
export async function call<T, L = void>(deps: Deps, op: Permission, atomic: boolean, writes: readonly Write<T, L>[]): Promise<Called<T>> {
  if (writes.some((w) => w.op !== op)) {
    throw new Error(`a call of ${op} holds a write of another op`)
  }
  if (writes.length === 0) {
    return { applied: [], refused: [], entry: null }
  }
  if (writes.length === 1) {
    const out = await write(deps, writes[0])
    const called: Called<T> = out.state === 'settled' ? { applied: [out.value], refused: [], entry: out.entry } : { applied: [], refused: [apart.get(out) ?? refused(0, new Error(out.reason))], entry: null }
    alone.set(called, out)
    return called
  }
  if (deps.scope) {
    throw new Error(`a call of ${writes.length} items of ${op} is the scope's: the scope signs one write at a time`)
  }
  if (deps.effect || deps.cause !== undefined) {
    throw new Error(`a call of ${writes.length} items of ${op} is an effect's: an effect writes one item at a time`)
  }
  const borrow = deps.borrow ?? holding(deps.db)
  try {
    if (deps.dry) {
      const loaded = await loadings(deps.db, writes)
      const judged = deps.dry.judged ? (w: Write<T, L>, v: T) => operated(w.payload(v), deps.operator) : undefined
      return await rehearsed(borrow, deps.actor, op, deps.dry.device, (db, proof) => trying(db, proof, atomic, writes, loaded, judged))
    }
    const requests = writes.map((w) => plain(w.request))
    const proof = await deps.sign(op, requests)
    return await retrying(async () => {
      const loaded = await loadings(deps.db, writes)
      return borrow((db) => calling(db, deps, op, atomic, writes, loaded, requests, proof))
    })
  } catch (e) {
    if (e instanceof Nothing) {
      return { applied: [], refused: e.refused, entry: null }
    }
    if (e instanceof Rehearsed) {
      const { applied, refused } = e.value as { applied: T[]; refused: Refusal[] }
      return { applied, refused, entry: DRY }
    }
    throw e
  }
}

// A dry run's items, each its state in a savepoint of its own and rolled
// back to it where it is refused, as a call's are. Plain, judged by
// nothing past its state: no `cella.item` opens it and no `cella.judge`
// runs the notary's guards on it; `judged`, each opened by `cella.item`
// and judged by `cella.judge` on the payload `judged` makes of it, as a
// call's item is. Where every item was refused, or the call is atomic
// and any was, nothing would apply.
async function trying<T, L>(
  db: Db,
  proof: Proof,
  atomic: boolean,
  writes: readonly Write<T, L>[],
  loaded: Loaded<L>[],
  judged?: (w: Write<T, L>, v: T) => unknown,
): Promise<{ applied: T[]; refused: Refusal[] }> {
  const applied: T[] = []
  const no: Refusal[] = []
  for (const [place, w] of writes.entries()) {
    await db.query('SAVEPOINT cella_item')
    try {
      if (judged) {
        await db.query('SELECT cella.item($1)', [place])
      }
      await db.query('SET CONSTRAINTS ALL DEFERRED')
      const value = await stating(w, loaded[place], db, proof)
      await db.query('SET CONSTRAINTS ALL IMMEDIATE')
      if (judged) {
        await db.query('SELECT cella.judge($1)', [judged(w, value)])
      }
      await db.query('RELEASE SAVEPOINT cella_item')
      applied.push(value)
    } catch (e) {
      if (code(e) !== REFUSED) {
        throw e
      }
      await db.query('ROLLBACK TO SAVEPOINT cella_item')
      await db.query('RELEASE SAVEPOINT cella_item')
      no.push(refused(place, e))
    }
  }
  if (no.length === writes.length) {
    throw new Nothing(no)
  }
  if (atomic && no.length) {
    throw new Nothing(rolled(writes.length, no))
  }
  return { applied, refused: no }
}

// An atomic call some items' refusals rolled back, every item by its
// place: each its judgment refused by its own reason and fix, each other,
// which passed its judgment and was rolled back with the call, by the
// call's, naming the places whose refusal rolled it back.
function rolled(length: number, no: readonly Refusal[]): Refusal[] {
  const places = no.map((r) => r.item)
  const named = places.length === 1 ? `item ${places[0]}` : `items ${places.slice(0, -1).join(', ')} and ${places.at(-1)}`
  const reason = `the call is atomic and ${named} ${places.length === 1 ? 'was' : 'were'} refused`
  const fix = `Fix ${named}, or call without ${places.length === 1 ? 'it' : 'them'}.`
  return Array.from({ length }, (_, place) => no.find((r) => r.item === place) ?? { item: place, reason, fix })
}

// A call none of whose items stands, which rolls its transaction back.
class Nothing extends Error {
  readonly refused: Refusal[]
  constructor(refused: Refusal[]) {
    super('nothing applied')
    this.refused = refused
  }
}

async function calling<T, L>(db: Db, deps: Deps, op: Permission, atomic: boolean, writes: readonly Write<T, L>[], loaded: Loaded<L>[], requests: unknown[], proof: Proof): Promise<Called<T>> {
  const { actor } = deps
  await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
  await db.query('SELECT cella.begin($1, $2, $3)', [op, actor, { request: requests, ...proof }])
  const applied: T[] = []
  const no: Refusal[] = []
  const items: unknown[] = []
  for (const [place, w] of writes.entries()) {
    await db.query('SAVEPOINT cella_item')
    try {
      await db.query('SELECT cella.item($1)', [place])
      // The item before made its checks immediate; this one's, such as an
      // entry balancing, wait for its state, as a single write's do.
      await db.query('SET CONSTRAINTS ALL DEFERRED')
      const value = await stating(w, loaded[place], db, proof)
      await db.query('SET CONSTRAINTS ALL IMMEDIATE')
      const payload = operated(w.payload(value), deps.operator)
      await db.query('SELECT cella.judge($1)', [payload])
      await db.query('RELEASE SAVEPOINT cella_item')
      applied.push(value)
      items.push(payload)
    } catch (e) {
      if (code(e) !== REFUSED) {
        throw e
      }
      await db.query('ROLLBACK TO SAVEPOINT cella_item')
      await db.query('RELEASE SAVEPOINT cella_item')
      no.push(refused(place, e))
      items.push(requests[place])
    }
  }
  if (no.length === writes.length) {
    throw new Nothing(no)
  }
  if (atomic && no.length) {
    throw new Nothing(rolled(writes.length, no))
  }
  // A refusal past the items, the notary's at `submit` or a required
  // reaction's, refuses the call whole: each item its judgment refused by
  // its own reason, each other by the call's.
  const whole = (e: unknown) => new Nothing(writes.map((_, place) => no.find((r) => r.item === place) ?? refused(place, e)))
  let entry: number
  try {
    const { rows } = await db.query<{ verdict: string }>(
      'SELECT verdict FROM cella.submit($1, $2, $3, $4, $5, $6)',
      [op, JSON.stringify(items), JSON.stringify(no), actor, { request: requests, ...proof }, atomic],
    )
    entry = Number(rows[0].verdict)
  } catch (e) {
    throw code(e) === REFUSED ? whole(e) : e
  }
  const asked = requests.filter((_, place) => !no.some((r) => r.item === place))
  const then = await reacting(deps, op, asked, { tx: db, cause: entry, depth: 0, proof })
  const lost = await lacking(db, op, then)
  if (lost) {
    throw whole(new Error(`${op} needs ${lost.op}, which was refused: ${lost.reason}`))
  }
  return { applied, refused: no, entry }
}

// A plural command called with one item, answering that write's outcome,
// as a form's post does.
export function single<I, T, A extends unknown[]>(command: (items: I[], deps: Deps, ...rest: A) => Promise<Called<T>>, ...rest: A) {
  return async (input: I, deps: Deps): Promise<Settled<T> | Refused> => {
    const out = alone.get(await command([input], deps, ...rest))
    if (!out) {
      throw new Error('a call of one answered no outcome of its write')
    }
    return out as Settled<T> | Refused
  }
}

// A plural command's action (architecture/record-changes.md, "Plural calls"): a form's
// post read into one item and called as a call of one, the write it
// always was (`single`); and a client's call of several, each item's
// form read by the same reader and the command called once with them
// all, handed `atomic` only where the caller asked, so a command whose
// label does not leave it to them refuses the ask before it signs.
// `fields` declares what the form reads, and the reader is handed a form
// reading no other.
export function plural<I, T>(
  op: Permission,
  input: (form: Form, id: string | undefined, deps: Deps) => I | Promise<I>,
  command: (items: I[], deps: Deps, o?: { atomic?: boolean }) => Promise<Called<T>>,
  fields?: FormFields,
): Served {
  const one = single(command)
  const read = (form: Form, id: string | undefined, deps: Deps) => input(fields ? declared(op, fields, form) : form, id, deps)
  return {
    op,
    ...(fields ? { fields } : {}),
    run: async (form, deps, id) => {
      const request = await read(form, id, deps)
      return { request, done: done(op, await one(request, deps)) }
    },
    call: async (items, deps, asked) => {
      const request: I[] = []
      for (const i of items) {
        request.push(await read(i.form, i.id, deps))
      }
      const called = await command(request, deps, asked === undefined ? {} : { atomic: asked })
      return { request, called, done: concluded(op, called) }
    },
  }
}

// A call's outcome as one write's: settled with its entry where any item
// applied, refused with each item's reason by its place where none did.
const concluded = (op: Permission, c: Called<unknown>): Done =>
  c.entry !== null
    ? { op, state: 'settled', entry: c.entry, then: [] }
    : { op, state: 'refused', reason: c.refused.map((r) => `item ${r.item}: ${r.reason}`).join('; ') || 'the call holds no item', then: [] }

// The reactions to a write of `op` that settled as entry `e.cause`, run
// in its transaction, each write they make an effect citing it; five
// effects from the decision at most, as the notary allows.
async function reacting(deps: Deps, op: Permission, request: unknown, e: Effect): Promise<Done[]> {
  deps.hear?.(op, request, e.cause)
  if (!deps.react || e.depth >= 5) {
    return []
  }
  return deps.react(op, request, { ...deps, db: e.tx, borrow: undefined, effect: { ...e, depth: e.depth + 1 } })
}

// The first effect among `then` that `op` requires and that was refused:
// one a `cella.follows` row requires, or a call of a plugin's effect along
// a requirement edge (`needed`), which also fails it where it failed.
async function lacking(tx: Db, op: Permission, then: Done[]): Promise<Done | undefined> {
  const carried = then.find((d) => needed.has(d) && d.state !== 'settled')
  if (carried) {
    return carried
  }
  const refused = then.filter((d) => d.state === 'refused')
  if (!refused.length) {
    return undefined
  }
  const { rows } = await tx.query<{ op: string }>('SELECT op FROM cella.follows WHERE cause = $1 AND required', [op])
  return refused.find((d) => rows.some((r) => r.op === d.op))
}

// An effect: no signature, the decision's transaction, and a savepoint of
// its own. Its load, on that transaction, since no reader asks for an
// effect, then its state, then `cella.follow` citing its cause, then the
// reactions to it, each an effect citing it. A refusal rolls it back to
// its savepoint and records it forgone (`cella.forgo`) with the refusal's
// reason, and the decision and the other effects stand. An effect it
// requires refused rolls it back with every effect after it and forgoes
// each, its own reason naming the refusal.
async function effect<T, L>(deps: Deps, e: Effect, w: Write<T, L>): Promise<Settled<T> | Refused> {
  const { tx } = e
  const savepoint = `effect_${e.depth}`
  const request = plain(w.request)
  await tx.query(`SAVEPOINT ${savepoint}`)
  let entry: number
  let value: T
  try {
    // The decision made its checks immediate; an effect's own, such as an
    // entry balancing, wait for its state, as a decision's do.
    await tx.query('SET CONSTRAINTS ALL DEFERRED')
    value = await w.state(tx, e.proof, w.load ? await w.load(tx) : (undefined as L))
    await tx.query('SET CONSTRAINTS ALL IMMEDIATE')
    const { rows } = await tx.query<{ verdict: string }>('SELECT verdict FROM cella.follow($1, $2, $3)', [w.op, operated(kept(w.payload(value), undefined), deps.operator), e.cause])
    entry = Number(rows[0].verdict)
  } catch (err) {
    if (code(err) !== REFUSED) {
      throw err
    }
    await tx.query(`ROLLBACK TO SAVEPOINT ${savepoint}`)
    await tx.query(`RELEASE SAVEPOINT ${savepoint}`)
    return forgo(tx, w.op, e.cause, (err as Error).message)
  }
  const then = await reacting(deps, w.op, request, { ...e, cause: entry })
  const lost = await lacking(tx, w.op, then)
  if (lost) {
    await tx.query(`ROLLBACK TO SAVEPOINT ${savepoint}`)
    await tx.query(`RELEASE SAVEPOINT ${savepoint}`)
    const why = `${w.op} is forgone with ${lost.op}, which it requires: ${lost.reason}`
    const out = await forgo(tx, w.op, e.cause, why)
    outcomes.set(out, await forgoing(tx, then, out.verdict, why))
    return out
  }
  await tx.query(`RELEASE SAVEPOINT ${savepoint}`)
  const settled: Settled<T> = { state: 'settled', entry, value }
  outcomes.set(settled, then)
  return settled
}

// An effect recorded forgone, citing `cause`; its verdict is the entry
// that records it.
async function forgo(tx: Db, op: Permission, cause: number, reason: string): Promise<Refused> {
  const { rows } = await tx.query<{ verdict: string }>('SELECT verdict FROM cella.forgo($1, $2, $3)', [op, cause, reason])
  const out: Refused = { state: 'refused', verdict: Number(rows[0].verdict), reason }
  forgone.add(out)
  return out
}

// The effects a forgone cause had, rolled back with it, each forgone again
// citing the cause's forgone entry: a settled one with the cause's reason,
// one already forgone with its own.
async function forgoing(tx: Db, then: Done[], cause: number, why: string): Promise<Done[]> {
  const out: Done[] = []
  for (const d of then) {
    const f = await forgo(tx, d.op, cause, d.state === 'refused' && d.reason ? d.reason : why)
    out.push({ op: d.op, state: 'refused', entry: f.verdict, verdict: f.verdict, reason: f.reason, forgone: true, then: await forgoing(tx, d.then, f.verdict, why) })
  }
  return out
}
