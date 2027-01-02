// powers: every action declares the power it needs, registered in SQL,
// which the guards read and which is the source of truth: in cella.power
// for a power an individual mandate or a legal mandate grants, or in
// motion.cites for one a collective mandate grants, used by a motion of
// its circle, or in motion.stance_power for the one a procedure gives the
// seats on a motion's roll. It is mirrored in the action's label in
// commands.ts, which the TypeScript reads. This keeps the two equal: every power in one is
// in the other, with the same amount field. No action is allowed by
// omission: the one with no power, the log's first entry, declares the
// check `first`, which SQL must back. And every power is one an org can
// grant, or the law gives: a mandate a fixture adopts, or a legal mandate
// a pack enacts, names it; and every op a mandate scoped to its holder
// covers registers whose record it concerns. Every action folds, too:
// a slice's SQL registers how its entry applies to the state before it
// (architecture/commands.md, "Folds").

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { home } from './layers.mjs'

// What each commands.ts declares, imported as the TypeScript reads it.
export async function declared(repo, dirs) {
  const out = []
  for (const dir of dirs) {
    const file = join(repo, dir, home(join(repo, dir), 'models'), 'commands.ts')
    if (!existsSync(file)) {
      continue
    }
    const { actions } = await import(pathToFileURL(file).href)
    for (const [op, label] of Object.entries(actions ?? {})) {
      out.push({ op, power: label.power ?? null, amount: label.amount ?? null, check: label.check ?? null, file: join(dir, home(join(repo, dir), 'models'), 'commands.ts') })
    }
  }
  return out
}

// Where commands.ts and the SQL disagree. `ops` lists every declared
// action by its id, `op`, with or without a power; `registered`, the rows
// of cella.power; `cites`, the rows of motion.cites, each an action a
// motion carries with the power its circle's collective mandate grants;
// `stances`, the rows of motion.stance_power, the power a stance needs,
// which a motion's procedure gives the seats on its roll.
export function agree(ops, registered, cites = [], stances = []) {
  const errors = []
  const byOp = new Map()
  for (const r of registered) {
    if (byOp.has(r.op)) {
      errors.push(`${r.owner}: registers a power on ${r.op} twice`)
    }
    byOp.set(r.op, r)
  }
  const cited = new Map()
  for (const c of cites) {
    if (cited.has(c.op)) {
      errors.push(`${c.owner}: lists ${c.op} in motion.cites twice`)
    }
    cited.set(c.op, c)
  }
  const known = new Map(ops.map((o) => [o.op, o]))
  const say = (x) => (x.power ? `${x.power}${x.amount ? ` up to its ${x.amount}` : ''}` : 'no power')
  const given = new Map(stances.map((s) => [s.op, s]))
  for (const s of stances) {
    const o = known.get(s.op)
    if (!o) {
      errors.push(`${s.owner}: lists ${s.op} in motion.stance_power, which no commands.ts declares`)
    } else if (byOp.has(s.op) || cited.has(s.op)) {
      errors.push(`${o.file}: ${s.op} is listed in motion.stance_power and registered elsewhere: a stance's power is its procedure's alone`)
    } else if (s.power !== o.power || o.amount) {
      errors.push(`${o.file}: ${s.op} needs ${say(o)}, but motion.stance_power lists it with ${s.power}, which a procedure gives the seats on a roll and caps no amount`)
    }
  }
  for (const o of ops.filter((o) => o.power && !given.has(o.op))) {
    const r = byOp.get(o.op)
    const c = cited.get(o.op)
    if (r && c) {
      errors.push(`${o.file}: ${o.op} is registered in cella.power and listed in motion.cites: a power is a seat's or a motion's, never both`)
    } else if (c) {
      if (c.power !== o.power || o.amount) {
        errors.push(`${o.file}: ${o.op} needs ${say(o)}, but motion.cites lists it with ${c.power ?? 'no power'}, a collective mandate's, which caps no amount`)
      }
    } else if (!r) {
      errors.push(`${o.file}: ${o.op} needs ${say(o)}, which no SQL registers in cella.power, motion.cites or motion.stance_power`)
    } else if (r.power !== o.power || (r.amount ?? null) !== (o.amount ?? null)) {
      errors.push(`${o.file}: ${o.op} needs ${say(o)}, but cella.power registers ${say(r)}`)
    }
  }
  for (const r of registered) {
    const o = known.get(r.op)
    if (!o) {
      errors.push(`${r.owner}: registers a power on ${r.op}, which no commands.ts declares`)
    } else if (!o.power) {
      errors.push(`${o.file}: ${r.op} needs ${say(r)} in cella.power, which its label does not name`)
    }
  }
  for (const c of cites) {
    const o = known.get(c.op)
    if (!o) {
      errors.push(`${c.owner}: lists ${c.op} in motion.cites, which no commands.ts declares`)
    } else if (!o.power) {
      errors.push(`${o.file}: ${c.op} needs ${c.power ?? 'no power'} in motion.cites, which its label does not name`)
    }
  }
  return errors
}

// The checks a label may declare: `first`, backed by a guard registered on
// the action in cella.guard; `host`, a socket's command, backed by the
// socket a core feat offers for it (`cella.lets_socket`), on whose command
// circle-person's guard judges the power the record's own feat names;
// `link`, the membership feat's acceptance of an invitation alone, backed
// by its guard in cella.guard, whose authority is the link the invitation
// made.
const checks = new Set(['first', 'host', 'link'])
const linked = new Set(['membership:member:accept'])

// Where an action is allowed by omission: it names no power, and declares no
// check, or one that no SQL backs. `found` holds the literal rows the SQL
// registers: `guards` in cella.guard. A stance on a roll, `roll`, is no
// check: it needs the power its procedure gives the seats on the roll.
// What is the actor's own, `self`, is
// no check, with a power or without one: it needs the power a mandate
// scoped to its holder grants, `{scope: holder}`. Nor is a seat: what a
// seat allows is its roles' mandates and those granted to its circle's
// members. Nor is a passed motion, `decided`: what it carries needs the power
// its circle's collective mandate grants.
export function covered(ops, found) {
  const errors = []
  const judged = new Set(found.guards.map((r) => r.op))
  const none = new Set(['roll', 'self', 'seat', 'decided'])
  for (const o of ops.filter((o) => o.check === 'roll')) {
    errors.push(`${o.file}: ${o.op} checks roll, which is no check: a stance needs the power its procedure gives the seats on the roll, so name it, vote, and list it in motion.stance_power`)
  }
  for (const o of ops.filter((o) => o.check === 'self')) {
    errors.push(`${o.file}: ${o.op} checks self, which is no check: what is the actor's own needs the power a holder-scoped mandate grants, {scope: holder}, so name the power, as keep-profile or log-time`)
  }
  for (const o of ops.filter((o) => o.check === 'seat')) {
    errors.push(`${o.file}: ${o.op} checks seat, which is no check: a seat allows what its roles' mandates and its circle's members' grant, so name the power, as propose or discuss`)
  }
  for (const o of ops.filter((o) => o.check === 'decided')) {
    errors.push(`${o.file}: ${o.op} checks decided, which is no check: a passed motion carries what its circle's collective mandate grants, so name the power and list it in motion.cites, as admit-member`)
  }
  for (const o of ops.filter((o) => !o.power && !none.has(o.check))) {
    if (!o.check) {
      errors.push(`${o.file}: ${o.op} names neither a power nor a check: no action is allowed by omission`)
    } else if (!checks.has(o.check)) {
      errors.push(`${o.file}: ${o.op} declares the check ${o.check}, which is none of ${[...checks].join(', ')}`)
    } else if (o.check === 'link' && !linked.has(o.op)) {
      errors.push(`${o.file}: ${o.op} checks link, which only the membership feat's acceptance of an invitation declares: its authority is the link its invitation made, and any other write needs a power`)
    } else if (o.check === 'host') {
      if (!(found.sockets ?? []).some((s) => s.op === o.op)) {
        errors.push(`${o.file}: ${o.op} checks host, but no core feat offers a socket whose command it is, by cella.lets_socket: circle-person's guard judges a socket's command alone`)
      }
    } else if (!judged.has(o.op)) {
      errors.push(`${o.file}: ${o.op} checks ${o.check}, but no SQL registers a guard on it in cella.guard`)
    }
  }
  return errors
}

// Where an action does not fold: no SQL registers a fold on it by
// `cella.lets_fold`, so its entry would leave the log short of the state
// it made. `folds` holds the literal rows the SQL registers, as
// `found.folds`; a graft's fold on another slice's op counts for that op
// as the op's own slice's does.
export function unfolded(ops, folds) {
  const folding = new Set(folds.map((f) => f.op))
  return ops
    .filter((o) => !folding.has(o.op))
    .map((o) => `${o.file}: ${o.op} has no fold: register how its entry applies to the state before it, by cella.lets_fold in its slice's sql/`)
}

// Where a slice reacts to an op (`on`) that no row of `cella.follows` its
// own SQL registers lets an effect follow: the notary refuses every
// effect no row lets follow its cause. `sources` holds each of the
// slice's files, `{ file, owner, text }`; `follows` the rows its SQL
// registers by `cella.lets_follow`, as `found.follows`.
export function unfollowed(sources, follows) {
  const out = []
  for (const { file, owner, text } of sources) {
    for (const [, body] of text.matchAll(/\bon:\s*\{([^}]*)/g)) {
      for (const [, cause] of body.matchAll(/'([a-z-]+:[a-z-]+:[a-z-]+)'\s*:/g)) {
        if (!follows.some((f) => f.owner === owner && f.cause === cause)) {
          out.push(`${file}: reacts to ${cause}, which no cella.lets_follow of ${owner}'s lets an effect follow`)
        }
      }
    }
  }
  return out
}

// The powers a fixture's org grants: every mandate among the policies its
// closed motions adopt, as the seed adopts them, to a role, to a circle or
// to a circle's members, by the power its sentence marks, `{power:
// pay-supplier}`, with the scope it marks, `{scope: holder}`, or none.
// `motions` is the fixture's motion.toml `[[motion]]` list.
export function mandates(motions, fixture) {
  const out = []
  for (const m of (motions ?? []).filter((m) => m.closed)) {
    for (const a of (m.action ?? []).filter((a) => a.kind === 'policy' && a.args?.kind === 'mandate')) {
      const wording = a.args.wording ?? ''
      const scope = wording.match(/\{scope:\s*([^}]*?)\s*\}/)?.[1] ?? null
      for (const [, power] of wording.matchAll(/\{power:\s*([^}]*?)\s*\}/g)) {
        out.push({ power, scope, fixture, motion: m.id })
      }
    }
  }
  return out
}

// The powers the packs hold as the law's, each legal mandate a form's
// migration enacts (`policy.enact`), as tools/legal.mjs reads its rows,
// `{ row, at }`, which every org of the form holds with no motion; a row
// repealing the law grants no power, and none here.
export function enacted(rows) {
  return rows.filter(({ row }) => row.power).map(({ row, at }) => ({ power: row.power, scope: row.scope, fixture: `${row.form}'s law`, motion: null, file: at }))
}

// Where an action needs a power no org can be seen to grant: no
// mandate or collective mandate among the fixtures' adopted policies, nor
// legal mandate a pack enacts, names it. A stance's power, listed in motion.stance_power, is
// the procedure's to give the seats on a roll, and no mandate's.
export function granted(ops, grants, stances = []) {
  const given = new Set(stances.map((s) => s.op))
  const powers = new Set(grants.map((g) => g.power))
  const where = [...new Set(grants.map((g) => g.fixture))].join(', ') || 'no fixture'
  return ops
    .filter((o) => o.power && !given.has(o.op) && !powers.has(o.power))
    .map((o) => `${o.file}: ${o.op} needs ${o.power}, which no mandate, collective mandate or legal mandate grants in ${where}: adopt one in a fixture's closed motion, or declare the action only once it is built`)
}

// Where a mandate scoped to its holder, `{scope: holder}`, a fixture
// adopts or a pack enacts covers an op that registers no person its
// record concerns (`circle.lets_own`, as the SQL check reads it, `own`):
// core's guard would judge its holder's own by nothing the payload says.
// `listed` names the ops whose payload names only their record's id, or
// whose record the write itself makes, each with why
// (tools/whose.mjs), whose feat's guard keeps "their own" until their
// payload names their person; each is one its slice registers as its
// actor's own (`circle.lets_actor_own`, `actors`), so core's guard takes
// the actor as its person, and no op is registered so unlisted. It is a
// list that only shrinks, so a listed op that registers its person, or
// that no holder-scoped mandate covers, is refused too
// (architecture/commands.md, "Every power from a mandate").
export function unregistered(ops, grants, own, listed = new Map(), stances = [], actors = []) {
  const out = []
  const given = new Set(stances.map((s) => s.op))
  const registered = new Set(own.map((r) => r.op))
  const actor = new Map(actors.map((r) => [r.op, r]))
  const holder = new Map()
  for (const g of grants.filter((g) => g.scope === 'holder')) {
    holder.set(g.power, [...new Set([...(holder.get(g.power) ?? []), g.fixture])])
  }
  const covered = ops.filter((o) => o.power && !given.has(o.op) && holder.has(o.power))
  for (const o of covered.filter((o) => !registered.has(o.op) && !listed.has(o.op))) {
    out.push(`${o.file}: ${o.op} needs ${o.power}, which ${holder.get(o.power).join(', ')} grants scoped to its holder, but registers no person its record concerns: register whose it is by circle.lets_own in its slice's pg driver, so core's guard judges the holder's own; until its payload names its person, list it in tools/whose.mjs with why, its feat's guard keeping "their own", and register it by circle.lets_actor_own`)
  }
  const known = new Map(ops.map((o) => [o.op, o]))
  for (const [op] of listed) {
    if (registered.has(op)) {
      out.push(`tools/whose.mjs: lists ${op}, which registers whose record it concerns by circle.lets_own: strike it, as the list only shrinks`)
    } else if (!covered.some((o) => o.op === op)) {
      out.push(`tools/whose.mjs: lists ${op}, which ${known.has(op) ? 'no mandate scoped to its holder covers' : 'no commands.ts declares'}: strike it, as the list only shrinks`)
    } else if (!actor.has(op)) {
      out.push(`tools/whose.mjs: lists ${op}, which its slice does not register as its actor's own: register it by circle.lets_actor_own in its slice's pg driver, so core's guard takes the actor as its person, or core's guard reaches none of its records`)
    }
  }
  for (const r of actors.filter((r) => !listed.has(r.op))) {
    out.push(`${r.at ?? r.owner}: registers ${r.op} as its actor's own by circle.lets_actor_own, which tools/whose.mjs does not list: list it there with why, or register whose record it concerns by circle.lets_own`)
  }
  return out
}

// Where a feat keeps a body or threads but not whole, as
// `cella scaffold` writes them (core body's doc, "Threads"): a `body`
// of core body's, a `bytea` column on a table of its schema, needs
// `<feat>:body:save`, needing `discuss`, its fold, its guard on the
// save's `base`, `<feat>.based`, and the session's mount, a `body:` in a
// collection of its slice; a thread's
// `<feat>.comment` table, its replies by `parent`, needs post, resolve
// and react,
// each needing `discuss` and folding, the `<feat>.mention` table and a
// guard on react, which reads whether the circle takes reactions. A body
// is written only through core body's two functions, as `sealed` below
// holds. `feats` lists each feat's core package, `{ name, file, mounts,
// sources }`, `file` its commands.ts, `mounts` whether its slice mounts a
// body, `sources` its server's TypeScript outside its `_tests/`, each
// `{ path, text }`; `found` is what the SQL check read, its columns,
// tables, guards, folds and what each function writes.
export function whole(feats, ops, found) {
  const out = []
  const byOp = new Map(ops.map((o) => [o.op, o]))
  const folds = new Set((found.folds ?? []).map((f) => f.op))
  const tables = new Set((found.tables ?? []).map((t) => t.key))
  const needs = (file, F, what, op) => {
    const o = byOp.get(op)
    if (!o) {
      return [`${file}: ${F} keeps ${what} but declares no ${op}: run cella scaffold, or declare it with its power and fold`]
    }
    return [
      ...(o.power === 'discuss' ? [] : [`${file}: ${op} needs ${o.power ?? 'no power'}, but ${what} is discussed: it needs discuss`]),
      ...(folds.has(op) ? [] : [`${file}: ${op} has no fold, so ${what} would not fold: register it by cella.lets_fold`]),
    ]
  }
  // A feat with one body names it the entity `body`, `${F}:body:save` (as
  // task's, project's do), served at POST /api/<feat>/save — but
  // report's own `save` already takes that verb, so its body's is given
  // one by hand.
  const singleVerb = { report: 'save-body' }
  for (const { name: F, file, mounts, sources } of feats) {
    // Its address is POST /api/<feat>/<verb>, the entity playing no part
    // in it, so a feat with several bodies (account's, returns') needs
    // a verb of its own for each: its guard's function is still named by
    // its table, `based_<table>`, which finds it whatever its verb is,
    // `save-<table>`.
    const bodies = (found.columns ?? []).filter((c) => c.key.split('.')[0] === F && c.key.endsWith('.body') && c.type === 'bytea')
    for (const body of bodies) {
      const table = body.key.split('.')[1]
      const what = `a body in ${body.key}`
      out.push(...sealed(F, `${F}.${table}`, found, sources))
      if (bodies.length === 1) {
        const op = `${F}:body:${singleVerb[F] ?? 'save'}`
        out.push(...needs(file, F, what, op))
        if (!(found.guards ?? []).some((g) => g.op === op && g.fn === `${F}.based(jsonb)`)) {
          out.push(`${file}: ${F} keeps ${what} but no guard ${F}.based on ${op}: a save whose base is not the body it replaces would erase another editor's`)
        }
        continue
      }
      const based = `${F}.based_${table}`
      const guard = (found.guards ?? []).find((g) => g.fn === `${based}(jsonb)`)
      if (!guard) {
        out.push(`${file}: ${F} keeps ${what} but no guard ${based} on its save: a save whose base is not the body it replaces would erase another editor's`)
        continue
      }
      out.push(...needs(file, F, what, guard.op))
    }
    if (bodies.length && mounts < bodies.length) {
      const named = bodies.map((b) => b.key).join(', ')
      out.push(
        mounts
          ? `${file}: ${F} keeps bodies in ${named} but mounts only ${mounts} in core body's session: each collection names body: { circle, saved, save }`
          : `${file}: ${F} keeps a body in ${named} but mounts none in core body's session: its collection names body: { circle, saved, save }`,
      )
    }
    if (tables.has(`${F}.comment`) && (found.columns ?? []).some((c) => c.key === `${F}.comment.parent`)) {
      const what = `threads in ${F}.comment`
      for (const verb of ['post', 'resolve', 'react']) {
        out.push(...needs(file, F, what, `${F}:comment:${verb}`))
      }
      if (!tables.has(`${F}.mention`)) {
        out.push(`${file}: ${F} keeps ${what} but no ${F}.mention: a comment's mentions are rows the Inbox reads`)
      }
      if (!(found.guards ?? []).some((g) => g.op === `${F}:comment:react` && g.owner === F)) {
        out.push(`${file}: ${F} keeps ${what} but no guard on ${F}:comment:react: a reaction is refused where its circle turned reactions off`)
      }
    }
  }
  return out
}

// Where a feat's body in `record`, its table, bypasses core body's two
// functions, so that registering it personal would not seal it: every
// function of the SQL that sets it sets it to `cella.body_folded` naming
// the table, and every string of its server's TypeScript that updates or
// inserts it returns as its `snapshot` what `cella.body_logged` answers
// naming the table, and the body by no other column, one of them at
// least (core body's doc, "Personal bodies"). A function is read by its
// own body and a string by its text: SQL a name built at run time spells
// no tool sees.
export function sealed(F, record, found, sources) {
  const out = []
  const why = `so a body its slice registers personal would enter the log as written (core body's doc, "Personal bodies")`
  for (const [fn, f] of found.written ?? []) {
    const sets = (f.writes ?? []).filter((w) => w.table === record && w.cols.includes('body')).flatMap((w) => w.sets?.body ?? [null])
    if (sets.some((c) => c?.fn !== 'cella.body_folded' || c.first !== record)) {
      out.push(`${f.path}:${f.line}: ${fn} sets the body of ${record} otherwise than to cella.body_folded('${record}', …), ${why}: set it to cella.body_folded('${record}', <key>, <id>, n, <snapshot>)`)
    }
  }
  const escaped = record.replace('.', '\\.')
  const writes = new RegExp(String.raw`\bUPDATE\s+${escaped}\b[\s\S]*?\bSET\b[\s\S]*?\bbody\s*=|\bINSERT\s+INTO\s+${escaped}\s*\([^)]*\bbody\b`, 'gi')
  const logged = new RegExp(String.raw`^cella\.body_logged\(\s*'${escaped}'`)
  const literals = /`(?:[^`\\]|\\.)*`|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g
  let any = false
  for (const { path, text } of sources ?? []) {
    for (const m of text.matchAll(literals)) {
      const sql = m[0].slice(1, -1)
      const levels = depths(sql)
      const line = `${path}:${text.slice(0, m.index).split('\n').length}`
      // Every write setting the body is judged, not only the first: its
      // statement returns what its handler logs only at its top level, so
      // one nested in a WITH or a subquery is refused whatever it returns,
      // for the outer statement's snapshot is not its own.
      for (const write of sql.matchAll(writes)) {
        if (levels[write.index] !== 0) {
          out.push(`${line}: sets the body of ${record} in a statement nested in a WITH or a subquery, whose snapshot is not the one its handler logs, ${why}: set it by a statement of its own returning cella.body_logged('${record}', <key>, <id>::text, body) AS snapshot`)
        } else if (logs(sql, write.index, levels, logged)) {
          any = true
        } else {
          out.push(`${line}: sets the body of ${record} but returns as its snapshot something other than cella.body_logged('${record}', …), or the body by another column, ${why}: return cella.body_logged('${record}', <key>, <id>::text, body) AS snapshot, and the body by no other column`)
        }
      }
    }
  }
  if (!any && sources) {
    out.push(`${F}: keeps a body in ${record}.body but its server sets it nowhere through cella.body_logged('${record}', …), ${why}: save it by an UPDATE returning cella.body_logged('${record}', <key>, <id>::text, body) as the entry's snapshot`)
  }
  return out
}

// Whether a statement setting a body, its write at `at` in `sql` and at
// its top level by `levels`, returns at that level, by the first
// RETURNING after it, as its `snapshot` the call `logged` matches, whole,
// and the body by no other column, the statement ending there or at a
// semicolon with nothing after it: the snapshot its handler writes to the
// log is the one it returns, so one returned beside the call,
// `encode(body, 'hex') AS snapshot, cella.body_logged(…) AS ignored`,
// logs the body as written, and so does a call a statement nested in it
// returns.
function logs(sql, at, levels, logged) {
  const returning = /\bRETURNING\b/gi
  returning.lastIndex = at
  let from = -1
  for (let m; (m = returning.exec(sql)); ) {
    if (levels[m.index] === 0) {
      from = m.index + m[0].length
      break
    }
  }
  if (from < 0) {
    return false
  }
  // Its returned columns, split at the commas of its top level.
  const items = []
  let i = from
  for (; i < sql.length && !(levels[i] === 0 && sql[i] === ';'); i++) {
    if (levels[i] === 0 && sql[i] === ',') {
      items.push(sql.slice(from, i))
      from = i + 1
    }
  }
  if (sql.slice(i + 1).trim()) {
    return false
  }
  items.push(sql.slice(from, i))
  let snapshot = false
  for (const item of items) {
    const [, expr, alias] = item.trim().match(/^([\s\S]*?)(?:\s+AS\s+"?(\w+)"?)?$/i)
    if (alias === 'snapshot' && logged.test(expr) && closes(expr)) {
      snapshot = true
    } else if (alias === 'snapshot' || /(^|\.)\*$|\bbody\b/i.test(expr.replace(/'(?:[^']|'')*'/g, "''"))) {
      return false
    }
  }
  return snapshot
}

// Each character's depth of parentheses in `sql`, null inside a quoted
// string or name, where neither a parenthesis nor a keyword counts.
function depths(sql) {
  const out = []
  let depth = 0
  let quote = null
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i]
    if (quote || c === "'" || c === '"') {
      out.push(null)
      quote = quote ? (c === quote ? null : quote) : c
    } else if (c === '(') {
      out.push(depth++)
    } else if (c === ')') {
      out.push((depth = Math.max(depth - 1, 0)))
    } else {
      out.push(depth)
    }
  }
  return out
}

// Whether a call's first parenthesis closes at its end, so nothing is
// joined to what it answers.
function closes(expr) {
  let depth = 0
  let quote = null
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i]
    if (quote) {
      quote = c === quote ? null : quote
    } else if (c === "'" || c === '"') {
      quote = c
    } else if (c === '(') {
      depth++
    } else if (c === ')' && !--depth) {
      return i === expr.length - 1
    }
  }
  return false
}

// The kinds, each a feat's collection, whose record keeps no body of its
// own, by architecture, not by oversight: a motion's text is its own,
// adopted once and never a live document
// (apps/org/core/libs/body/index.md, "Threads"); a document's content
// keeps its drafts and versions already, core body's own blocks under a
// richer session than a single save
// (apps/org/core/libs/body/index.md, "The model"); returns' statements are a view grouping
// `returns.part`'s rows, kept by the distribution's approval, with no
// row of its own a column could be added to. Each is named exactly, so a
// kind document or motion adds later mounts a body as any other does.
const bodyless = new Set(['document/documents', 'motion/motions', 'returns/statements'])

// A top-level key's whole object literal, by brace depth, from the first
// `collections: {` the text holds: `{ accounts: '… accounts: { … } …',
// periods: '…' }`. Both a slice's `api/index.ts` (or `api/slice.ts`,
// where a graft's writes move it there) and its `app/index.ts` shape
// their collections the same way, so the one reader finds a collection's
// mount and its page alike.
function blocks(text, of) {
  const m = text.match(new RegExp(`\\b${of}:\\s*\\{`))
  const out = {}
  if (!m) {
    return out
  }
  let i = m.index + m[0].length
  let depth = 1
  while (i < text.length && depth > 0) {
    if (depth === 1) {
      const key = /^\s*(\w+):\s*\{/.exec(text.slice(i))
      if (key) {
        const at = i + key[0].length - 1
        let d = 1
        let j = at + 1
        while (j < text.length && d > 0) {
          d += text[j] === '{' ? 1 : text[j] === '}' ? -1 : 0
          j++
        }
        out[key[1]] = text.slice(at, j)
        i = j
        continue
      }
    }
    depth += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0
    i++
  }
  return out
}

// Every kind a record page shows mounts a body: `cella scaffold body
// <feat>`, or by hand for a feat with more than one kind, as account's
// and returns' are. `feats` is `whole`'s list, with each feat's
// package directory added; a feat with no `app/index.ts` (none today) is
// skipped, and so is one core's own rule governs (circles, people,
// mandates, the log), since core is not a feat `embodied` is given.
export function embodied(repo, feats) {
  const out = []
  for (const { name: F, dir } of feats) {
    const appIndex = join(repo, dir, home(join(repo, dir), 'app'), 'index.ts')
    if (!existsSync(appIndex)) {
      continue
    }
    const api = join(repo, dir, home(join(repo, dir), 'api'))
    const apiText = existsSync(join(api, 'index.ts')) ? readFileSync(join(api, 'index.ts'), 'utf8') : ''
    const apiBlocks = { ...blocks(apiText, 'collections'), ...(existsSync(join(api, 'slice.ts')) ? blocks(readFileSync(join(api, 'slice.ts'), 'utf8'), 'collections') : {}) }
    const appText = readFileSync(appIndex, 'utf8')
    const paged = Object.entries(blocks(appText, 'collections')).filter(([, page]) => /\bpage:\s*\{/.test(page)).map(([kind]) => kind)
    // A page by core's spec, `page(<handle>, { … })`, of a collection the
    // module declares by `const <handle> = collection('<kind>', …)`.
    for (const [, handle, kind] of appText.matchAll(/const\s+(\w+)\s*=\s*collection(?:<[^>]*>)?\(\s*'(\w+)'/g)) {
      if (new RegExp(`\\bpage(?:<[^>]*>)?\\(\\s*${handle}\\s*,`).test(appText)) {
        paged.push(kind)
      }
    }
    for (const kind of paged) {
      if (bodyless.has(`${F}/${kind}`)) {
        continue
      }
      if (!/^\s+body:\s*[{\w]/m.test(apiBlocks[kind] ?? '')) {
        out.push(`${appIndex}: ${F}'s ${kind} has a record page but mounts no body: every record has one, by cella scaffold body ${F}, or by hand where ${F} keeps more than one kind's`)
      }
    }
  }
  return out
}
