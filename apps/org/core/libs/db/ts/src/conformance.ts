import { decide, isSqlOnly, said, type Declared, type Rule } from '@cella/org-models'
import { saying, whens, type Column, type Columns, type Guard } from './rules.ts'
import type { Db } from './index.ts'

// The conformance suite: what holds a slice's rules and its guards to
// one another, run by each ruled slice's `_tests/conformance.test.ts`
// (`cella test conformance`; architecture/record-changes.md, "Rules, enforced twice").
// Every guard the slice registers is one its pg driver lists, from its
// rules or marked `sqlOnly`; each listed guard's `WHEN`s are its rules
// compiled, token for token and in order; and over generated states the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule. Each check returns what is wrong, and the
// test asserts there is nothing. A new driver passes the same suite.

type Any = Record<string, unknown>

// Read past a string's quotes, an identifier's, or a comment.
const skip = (s: string, i: number): number => {
  if (s[i] === "'" || s[i] === '"') {
    const q = s[i]
    let j = i + 1
    while (j < s.length) {
      if (s[j] === q && s[j + 1] === q) {
        j += 2
      } else if (s[j] === q) {
        return j + 1
      } else {
        j += 1
      }
    }
    return j
  }
  if (s.startsWith('--', i)) {
    const end = s.indexOf('\n', i)
    return end < 0 ? s.length : end
  }
  return i
}

// The words of a text outside its quotes and comments, with where each
// starts and ends.
function words(s: string): { word: string; at: number; end: number }[] {
  const out = []
  let i = 0
  while (i < s.length) {
    const j = skip(s, i)
    if (j !== i) {
      i = j
      continue
    }
    const m = /^[A-Za-z_][A-Za-z_0-9]*/.exec(s.slice(i, i + 64))
    if (m && (i === 0 || !/[A-Za-z_0-9.]/.test(s[i - 1]))) {
      out.push({ word: m[0].toUpperCase(), at: i, end: i + m[0].length })
      i += m[0].length
    } else {
      i += 1
    }
  }
  return out
}

// A guard's text as the compiler writes it: one space for any run of
// white space, none inside a parenthesis's edge.
export const spaced = (s: string): string =>
  s
    .replace(/\s+/g, ' ')
    .replace(/\( /g, '(')
    .replace(/ \)/g, ')')
    .trim()

// The `WHEN`s of the guard function `fn`, `<schema>.<name>`, as the last
// migration that makes it writes them: those of the `CASE` its body
// selects, at its top level, in order, and `ELSE` last where it refuses
// otherwise too, which no rule compiles to. Null where its body is no
// `SELECT CASE`, a guard that is SQL's alone.
export function caseWhens(sql: string, fn: string): string[] | null {
  return cases(sql, fn)?.map((c) => c.when) ?? null
}

// The same `WHEN`s, each with its `THEN`, the words it refuses in, as
// written, an `ELSE`'s its own.
export function cases(sql: string, fn: string): { when: string; then: string }[] | null {
  const made = [...sql.matchAll(new RegExp(`CREATE (?:OR REPLACE )?FUNCTION ${fn.replace('.', '\\.')}\\(`, 'g'))].at(-1)
  if (!made) {
    return null
  }
  const from = made.index
  const body = sql.slice(from, sql.indexOf('\nEND;', from) < 0 ? sql.length : sql.indexOf('\nEND;', from))
  const ws = words(body)
  const atomic = ws.findIndex((w, i) => w.word === 'BEGIN' && ws[i + 1]?.word === 'ATOMIC')
  if (atomic < 0 || ws[atomic + 2]?.word !== 'SELECT' || ws[atomic + 3]?.word !== 'CASE') {
    return null
  }
  const out: { when: string; then: string }[] = []
  let depth = 1
  let start = -1
  // Where the last WHEN's or the ELSE's THEN starts, until the next of
  // them, or the CASE's END, closes it.
  let then = -1
  const close = (at: number) => {
    if (then >= 0) {
      out[out.length - 1].then = spaced(body.slice(then, at))
      then = -1
    }
  }
  for (const w of ws.slice(atomic + 4)) {
    if (w.word === 'CASE') {
      depth += 1
    } else if (w.word === 'END') {
      depth -= 1
      if (depth === 0) {
        close(w.at)
        return out
      }
    } else if (depth === 1 && w.word === 'WHEN') {
      close(w.at)
      start = w.end
    } else if (depth === 1 && w.word === 'THEN' && start >= 0) {
      // A WHEN whose THEN is NULL lets the write stand, which no rule's
      // WHEN does: it is kept with its THEN, so no rule compiles to it.
      const passes = /^[\s(]*NULL\b/i.test(body.slice(w.end))
      out.push({ when: spaced(body.slice(start, w.at)) + (passes ? ' THEN NULL' : ''), then: '' })
      start = -1
      then = w.end
    } else if (depth === 1 && w.word === 'ELSE') {
      close(w.at)
      out.push({ when: 'ELSE', then: '' })
      then = w.end
    }
  }
  return null
}

// What is wrong between the guards the database holds as the slice's,
// each `cella.guard` row's command and `fn` as Postgres writes it,
// `<schema>.<name>(jsonb)`, and those its driver lists: each must be
// listed, each listed one registered, and a guard from rules registered
// on exactly the commands it lists, each of them.
export function unlisted(registered: readonly { op: string; fn: string }[], guards: readonly Guard<Any>[]): string[] {
  const on = new Map<string, Set<string>>()
  for (const r of registered) {
    const fn = r.fn.replace(/\(jsonb\)$/, '')
    on.set(fn, (on.get(fn) ?? new Set()).add(r.op))
  }
  const listed = new Set(guards.map((g) => g.fn))
  const problems = [
    ...[...on.keys()].filter((f) => !listed.has(f)).map((f) => `${f} guards a command, and the driver lists it neither from rules nor sqlOnly`),
    ...[...listed].filter((f) => !on.has(f)).map((f) => `${f} is listed, and no command is guarded by it`),
  ]
  for (const g of guards) {
    const ops = on.get(g.fn)
    if (!('on' in g) || !ops) {
      continue
    }
    problems.push(
      ...g.on.filter((op) => !ops.has(op)).map((op) => `${g.fn} is listed on ${op}, and does not guard it`),
      ...[...ops].filter((op) => !g.on.includes(op)).map((op) => `${g.fn} guards ${op}, which its listing does not name`),
    )
  }
  return problems
}

// What is wrong between a slice's guards, as its migrations `sql` make
// them, and its rules: each guard from rules has, on each command it
// judges, its rules' `WHEN`s (those it names, where it names its own),
// compiled, in order, a `sqlOnly` rule's written by hand at its place; a guard listed `sqlOnly` says why; and
// each command a rule judges, but one marked `tsOnly`, is one a guard
// from rules runs.
export function unheld(sql: string, rules: readonly Declared[], guards: readonly Guard<Any>[]): string[] {
  const problems: string[] = []
  const ruled = guards.filter((g): g is Extract<Guard<Any>, { on: readonly string[] }> => 'on' in g)
  for (const g of guards) {
    if ('sqlOnly' in g && !g.sqlOnly.trim()) {
      problems.push(`${g.fn} is listed sqlOnly and says not why`)
    }
  }
  for (const g of ruled) {
    const written = caseWhens(sql, g.fn)
    if (!written) {
      problems.push(`${g.fn} is no SELECT CASE of WHENs a migration makes; list it sqlOnly, or write it so`)
      continue
    }
    for (const op of g.on) {
      const compiled = whens(g.rules ?? rules, op, g.columns)
      if (compiled.length !== written.length) {
        problems.push(`${g.fn} on ${op} has ${written.length} WHENs, and ${compiled.length} rules judge it`)
        continue
      }
      compiled.forEach((c, i) => {
        if (c !== null && written[i] === 'ELSE') {
          problems.push(`${g.fn} on ${op}: its ELSE refuses, which no rule compiles to; the rule there is sqlOnly`)
        } else if (c !== null && spaced(c) !== written[i]) {
          problems.push(`${g.fn} on ${op}, WHEN ${i + 1}: the guard writes\n  ${written[i]}\nand its rule compiles to\n  ${spaced(c)}`)
        }
      })
    }
  }
  // A rule runs on a command where a guard from rules judges it and
  // names its own rules among them, or names none.
  const runs = (r: Declared, op: string) => ruled.some((g) => g.on.includes(op) && (!g.rules || g.rules.includes(r)))
  for (const r of rules) {
    if (isSqlOnly(r) || r.tsOnly === undefined) {
      problems.push(...r.on.filter((op) => !runs(r, op)).map((op) => `the rule "${r.refuse.reason}" judges ${op}, which no guard from rules runs`))
    }
  }
  return problems
}

// What is wrong between the words a slice's guards refuse in, as its
// migrations `sql` make them, and its rules': each guard from rules, on
// each command it judges, says in each `THEN` its rule's words compiled,
// token for token, a `sqlOnly` rule's among them, so a refusal reads the
// same in the preview and from the notary. A guard whose `WHEN`s are not
// its rules' is `unheld`'s to name, and passed over here.
export function unsaid(sql: string, rules: readonly Declared[], guards: readonly Guard<Any>[]): string[] {
  const problems: string[] = []
  for (const g of guards) {
    if (!('on' in g)) {
      continue
    }
    const written = cases(sql, g.fn)
    for (const op of g.on) {
      const mine = (g.rules ?? rules).filter((r) => r.on.includes(op) && (isSqlOnly(r) || r.tsOnly === undefined))
      if (!written || written.length !== mine.length) {
        continue
      }
      mine.forEach((r, i) => {
        const words = spaced(saying(r, g.columns))
        if (written[i].then !== words) {
          problems.push(`${g.fn} on ${op}, THEN ${i + 1}: the guard says\n  ${written[i].then}\nand its rule "${r.refuse.reason}" compiles to\n  ${words}`)
        }
      })
    }
  }
  return problems
}

// A seeded generator, so a failure replays.
export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// States near one a command lets stand, `fitting`: now and then the
// record is not there, its `absent` fields nulled, and otherwise each
// field is changed now and then to one of its `others`, so both ways are
// reached and each rule is the first to refuse some.
export function vary<S extends object>(
  near: { fitting: S; others: { [K in keyof S]?: readonly S[K][] }; absent?: { [K in keyof S]?: S[K] } },
  n: number,
  seed: number,
): S[] {
  const r = random(seed)
  return Array.from({ length: n }, () => {
    if (near.absent && r() < 0.1) {
      return { ...near.fitting, ...near.absent }
    }
    const s: Any = { ...(near.fitting as Any) }
    for (const [k, xs] of Object.entries(near.others) as [string, unknown[]][]) {
      if (r() < 0.2) {
        s[k] = xs[Math.floor(r() * xs.length)]
      }
    }
    return s as S
  })
}

// A seed from a command's id, so each command's states are its own.
export const seedOf = (op: string): number => [...op].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)

const typed = (k: string, c: Column, states: readonly Any[], types: Readonly<Record<string, string>>): string => {
  if (types[k]) {
    return types[k]
  }
  if ('from' in c) {
    return 'jsonb'
  }
  if (c.type) {
    return c.type === 'number' ? 'bigint' : 'date'
  }
  const v = states.map((s) => s[k]).find((x) => x !== null && x !== undefined)
  // A day a rule reads is written YYYY-MM-DD, and read as a date.
  return typeof v === 'number' ? 'bigint' : typeof v === 'boolean' ? 'boolean' : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? 'date' : 'text'
}

// What is wrong between the compiled SQL of a guard from rules and
// `decide`, over the states generated for each command it judges: for
// each, Postgres runs the guard's compiled `WHEN`s over the state, read as
// a row, and the first that refuses is the first rule `decide` names; and
// over them all, each compiled rule is the first to refuse some, and some
// pass. A rule marked `sqlOnly` judges none of them here: its `WHEN` is
// SQL's alone. `types` names a field's Postgres type where its values do
// not say it.
export async function disagreeing<S extends object>(
  db: Db,
  rules: readonly Declared[],
  guard: Guard<S>,
  states: (op: string) => readonly S[],
  types: Readonly<Record<string, string>> = {},
): Promise<string[]> {
  if (!('on' in guard)) {
    return []
  }
  const problems: string[] = []
  const columns = guard.columns as Columns<Any>
  for (const op of guard.on) {
    const judged = states(op) as readonly Any[]
    const mine = (guard.rules ?? rules).filter((r): r is Rule => !isSqlOnly(r) && r.tsOnly === undefined && r.on.includes(op))
    if (!mine.length) {
      problems.push(`${guard.fn} on ${op}: no rule compiles to its SQL; list the guard sqlOnly`)
      continue
    }
    // The same columns, read from the generated row `j`; a list from its
    // rows, `l`, each field a number.
    const generated = Object.fromEntries(
      Object.entries(columns).map(([k, c]) => [
        k,
        'from' in c
          ? { from: `jsonb_to_recordset(j."${k}") AS l(${Object.keys(c.fields).map((f) => `"${f}" bigint`).join(', ')})`, fields: Object.fromEntries(Object.keys(c.fields).map((f) => [f, `l."${f}"`])) }
          : { ...c, sql: `j."${k}"` },
      ]),
    ) as Columns<Any>
    const record = Object.entries(columns).map(([k, c]) => `"${k}" ${typed(k, c, judged, types)}`)
    const compiled = whens(mine, op, generated) as string[]
    const which = compiled.map((w, i) => `WHEN ${w} THEN ${i}`).join(' ')
    // The words each refuses in, so SQL says over each state what `said`
    // writes in TypeScript.
    const words = compiled.map((w, i) => `WHEN ${w} THEN ${saying(mine[i], generated)}`).join(' ')
    const { rows } = await db.query<{ n: number; r: number | null; said: string | null }>(
      `SELECT j.n, CASE ${which} END AS r, CASE ${words} END AS said FROM jsonb_to_recordset($1) AS j(n int, ${record.join(', ')}) ORDER BY j.n`,
      [JSON.stringify(judged.map((s, n) => ({ n, ...s })))],
    )
    const firsts = new Set<number | null>()
    for (const { n, r, said: sql } of rows) {
      const ts = decide(mine, op, judged[n])
      const at = ts ? mine.indexOf(ts) : null
      if (at !== r) {
        problems.push(`${guard.fn} on ${op}: over ${JSON.stringify(judged[n])}, SQL refuses by ${r === null ? 'none' : `"${mine[r].refuse.reason}"`} and decide by ${at === null ? 'none' : `"${mine[at].refuse.reason}"`}`)
      } else if (ts && sql !== said(ts, judged[n])) {
        problems.push(`${guard.fn} on ${op}: over ${JSON.stringify(judged[n])}, SQL says "${sql}" and decide "${said(ts, judged[n])}"`)
      }
      firsts.add(r)
    }
    for (const [i, r] of mine.entries()) {
      if (!firsts.has(i)) {
        problems.push(`${guard.fn} on ${op}: no state generated is refused first by "${r.refuse.reason}"`)
      }
    }
    if (!firsts.has(null)) {
      problems.push(`${guard.fn} on ${op}: no state generated passes`)
    }
  }
  return problems
}

// The gaps a slice's rules and guards leave, each named with why: a
// guard SQL alone writes, a rule SQL alone holds, and one TypeScript
// alone does.
export function gaps(rules: readonly Declared[], guards: readonly Guard<Any>[]): string[] {
  return [
    ...guards.flatMap((g) => ('sqlOnly' in g ? [`guard ${g.fn}, sqlOnly: ${g.sqlOnly}`] : [])),
    ...rules.flatMap((r) => (isSqlOnly(r) ? [`rule "${r.refuse.reason}", sqlOnly: ${r.sqlOnly}`] : r.tsOnly !== undefined ? [`rule "${r.refuse.reason}", tsOnly: ${r.tsOnly}`] : [])),
  ]
}

// A guard `fn`, `<schema>.<name>`, as its migration made it, judging
// `payload` as `actor` writes it: the notary names `cella.actor()` only
// while it judges a write, so the guard is copied into `pg_temp`, its
// actor a literal, and run there. For a sqlOnly rule's test, in a
// transaction the test rolls back.
export async function judging(db: Db, fn: string, actor: string, payload: unknown): Promise<string | null> {
  const name = fn.slice(fn.indexOf('.') + 1)
  const { rows } = await db.query<{ def: string; actor: string }>(`SELECT pg_get_functiondef($1::regprocedure) AS def, quote_literal($2) AS actor`, [`${fn}(jsonb)`, actor])
  const { def, actor: literal } = rows[0]
  await db.query(def.replace(`FUNCTION ${fn}(`, `FUNCTION pg_temp.${name}(`).replaceAll('cella.actor()', `${literal}::text`))
  const judged = await db.query<{ verdict: string | null }>(`SELECT pg_temp.${name}($1) AS verdict`, [payload])
  return judged.rows[0].verdict
}

// A person the readers' states seat: in `circle`, by a role holding
// `power` over `scope`, or nothing where `power` is null; or, where
// `circle` is null, nowhere.
export interface Seat {
  person: string
  name: string
  role: string
  circle: string | null
  power: string | null
  scope: string
  policy: string
}

// The states the readers are judged over: two circles beside the
// assembly, `root`; for each of `powers`, a person seated in each circle
// by a role holding it there, and another seated in the assembly by a
// role holding it over that circle; a person seated by a role holding
// nothing, and one with no seat.
export function seats(root: string, powers: readonly string[]): { circles: string[]; seats: Seat[] } {
  const circles = [root, 'unread-a', 'unread-b']
  const out: Seat[] = []
  const add = (circle: string | null, power: string | null, scope: string) => {
    const n = out.length + 1
    out.push({ person: `unread-${n}@unread.example`, name: `Unread ${n}`, role: `unread-${n}`, circle, power, scope, policy: `m-unread/${n}` })
  }
  for (const power of powers) {
    for (const circle of circles) {
      add(circle, power, circle)
      if (circle !== root) {
        add(root, power, circle)
      }
    }
  }
  add('unread-a', null, 'unread-a')
  add(null, null, root)
  return { circles, seats: out }
}

const seated = (s: Seat): string =>
  s.circle === null ? 'with no seat' : s.power === null ? `seated in ${s.circle} with no power` : s.circle === s.scope ? `holding ${s.power} in ${s.circle}` : `holding ${s.power} over ${s.scope} from ${s.circle}`

// What is wrong between the readers a slice's preview names for a record,
// whom a mention of it may name (its collection's `readers`), and those
// row-level security lets read it, over the states `seats` generates for
// every power the database grants or reads by, `read` and `discuss`
// among them, and a record in each circle: for each record, each person
// is one the preview names exactly where, reading as them, row-level
// security shows them the record, and some person reads it and some
// does not. The slice's test writes the state, `stage`, its circles but
// the assembly and its seats, and each record, `make`, since a core
// library writes no feat's table; all of it in a transaction rolled
// back, so nothing stays.
export async function unread(
  db: Db,
  slice: {
    // The record's table, `<schema>.<table>`, keyed by `id` and owned by
    // its `circle`.
    table: string
    // Writes the circles, but the assembly, and the seats.
    stage: (db: Db, state: { circles: readonly string[]; seats: readonly Seat[] }) => Promise<void>
    // Makes a record `id` in `circle`.
    make: (db: Db, circle: string, id: string) => Promise<void>
    // Whom the preview names a reader of record `id`.
    readers: (db: Db, id: string) => Promise<readonly { person: string }[]>
  },
): Promise<string[]> {
  const problems: string[] = []
  await db.query('BEGIN')
  try {
    await db.query(`SET LOCAL cella.clock = '2026-10-24'`)
    const root = (await db.query<{ id: string }>(`SELECT circle.assembly() AS id`)).rows[0].id
    const powers = (
      await db.query<{ power: string }>(`SELECT power FROM cella.power UNION SELECT power FROM cella.reading UNION SELECT unnest(ARRAY['read', 'discuss']) ORDER BY power`)
    ).rows.map((r) => r.power)
    const state = seats(root, powers)
    await slice.stage(db, { circles: state.circles.filter((c) => c !== root), seats: state.seats })
    for (const circle of state.circles) {
      const id = `unread-${circle}`
      await slice.make(db, circle, id)
      const named = new Set((await slice.readers(db, id)).map((r) => r.person))
      const read = new Set<boolean>()
      for (const s of state.seats) {
        await db.query('SAVEPOINT reading')
        await db.query(`SELECT set_config('role', 'cella_app', true), set_config('cella.actor', $1, true)`, [s.person])
        const { rows } = await db.query<{ reads: boolean }>(`SELECT EXISTS (SELECT FROM ${slice.table} WHERE id = $1) AS reads`, [id])
        await db.query('ROLLBACK TO SAVEPOINT reading')
        const reads = rows[0].reads
        read.add(reads)
        if (reads && !named.has(s.person)) {
          problems.push(`${slice.table} ${id} in ${circle}: a person ${seated(s)} reads it by row-level security, and the preview names them no reader`)
        } else if (!reads && named.has(s.person)) {
          problems.push(`${slice.table} ${id} in ${circle}: the preview names a person ${seated(s)} a reader, and row-level security shows them no such record`)
        }
      }
      // Both ways are reached, or the states prove nothing.
      if (!read.has(true) || !read.has(false)) {
        problems.push(`${slice.table} ${id} in ${circle}: row-level security shows it to ${read.has(true) ? 'every' : 'no'} person generated`)
      }
    }
  } finally {
    await db.query('ROLLBACK')
  }
  return problems
}
