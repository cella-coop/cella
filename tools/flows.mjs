// cella flows: what a command binds, derived from what its guards read
// (_corpus/doc/architecture.md, "Permission propagation"). A link binds an end where
// a guard on its op reads it: an op's ends are the feats whose relations
// its guards read, each guard's body followed through the functions it
// calls by a qualified name, every overload of each, and through the
// views it reads, but the op's own slice, and the circles and the
// people, which every guard reads to judge authority and no graft joins,
// and, of an op a motion carries out, that motion, its authority and no
// record it binds. A guard motion's register functions attach binds on
// every op they attach it to, as its literal row would, and so does each function a
// graft registers by circle_person.register_binding to read an end of
// an op, which core's guard on every command reads. A bare name reaches only the catalog: a slice makes a function only in
// its own schema and sets no search_path but the catalog's, which the
// SQL check refuses, and its refusals are this tool's. They are written
// to `apps/org/flows.json`, which is committed: each op a guard binds an
// end of, each end and the guards that read it. With --check it refuses a
// file that differs from what the guards read, naming the op and the end
// gained or lost, or the guards that read it now; without, it writes the
// file. Either way it refuses an op whose registered ends differ from
// those it binds (`registered`), every op a graft guards among them, a
// feat's as its own, but the feats' ops `tools/guarded.mjs` lists, a list
// that only shrinks, and the grafts' ops it lists apart as holding no
// power of their own, each with why. It refuses, too, an op with a power
// that registers no owning resolver and is not the root's by design
// (`owned`), so its power would be judged over a circle its payload
// names, but those `tools/owned.mjs` lists, each making a record or keyed
// by a circle, with why.
//
//   node tools/flows.mjs [--check] [<repo>]

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { checkSql } from './sql-check.mjs'

export const FILE = 'apps/org/flows.json'

// The feats' ops a graft guards that register no end yet, a list that
// only shrinks, and apart the grafts' ops that hold no power of their own.
export const GUARDED = 'tools/guarded.mjs'

// The ops with a power that register no owning resolver, each making a
// record or keyed by a circle, with why.
export const OWNED = 'tools/owned.mjs'

// What a guard reads to judge authority, never a record it binds: core's
// circles and people, which feat-check refuses a graft joining.
const AUTHORITY = new Set(['circle', 'person'])

// The feat whose record an op a motion carries out reads as its authority,
// as every op reads the circles and the people, and binds no end by it:
// each op `motion.register_cite` lists (architecture.md, "Permission
// propagation").
const MOTION = 'motion'
const carried = (found, op) => (found.cites ?? []).some((c) => c.op === op)

// The feats whose records are a person's standing in the coop, its
// members' and its workers': a member and a worker are no end, as a person
// is, so an op whose every graft reading one declares it names one
// (`circle_person.register_unbound`) binds no end there.
const MEMBERS = new Set(['membership', 'employment'])

// The feats an end may be, by schema: the app's and its core's.
function feats(repo) {
  const out = new Set()
  for (const dir of ['apps/org/feats', 'apps/org/core/feats']) {
    for (const e of existsSync(join(repo, dir)) ? readdirSync(join(repo, dir)) : []) {
      out.add(e)
    }
  }
  return out
}

// Every overload and view a body reaches, and theirs, that the SQL makes:
// a call names a function, not an overload, so it reaches every overload
// of its name; a read of a view reads what its query reads.
function reached(found, sigs, seen = new Set()) {
  for (const sig of sigs.filter((s) => found.bodies.has(s) && !seen.has(s))) {
    seen.add(sig)
    const { calls, reads } = found.bodies.get(sig)
    reached(found, [...found.bodies].filter(([s, f]) => (f.view ? reads.has(s) : calls.has(f.name))).map(([s]) => s), seen)
  }
  return seen
}

// The overload a guard row names, by its signature as registered; where
// no function made matches it as spelled, every overload of its name.
function guard(found, fn) {
  const sig = fn.replace(/\s+/g, '')
  return found.bodies.has(sig) ? [sig] : [...found.bodies.keys()].filter((s) => s.split('(')[0] === sig.split('(')[0])
}

// Every guard on an op: each registered as a literal row, each that
// motion's register functions attach (motion/server/drivers/pg/
// 005-action.sql, 003-cites.sql), whichever file came first: a guard on
// what a motion asks to motion:motion:propose and every op listed as
// putting a motion, and a guard covering cited writes to every op listed
// as citing one; and each end's function a graft registers on an op,
// which core's guard `circle_person.empowered` reads.
function guards(found) {
  const puts = ['motion:motion:propose', ...(found.puts ?? []).map((p) => p.op)]
  const cites = (found.cites ?? []).map((c) => c.op)
  return [
    ...found.guards,
    ...(found.asks ?? []).flatMap((g) => puts.map((op) => ({ ...g, op }))),
    ...(found.covers ?? []).flatMap((g) => cites.map((op) => ({ ...g, op }))),
    ...(found.bindings ?? []).map((b) => ({ op: b.op, fn: b.fn, owner: b.owner })),
  ]
}

// The feats a function reads, through what it calls and the views it
// reads, but the op's own slice's and the circles' and the people's, and
// the motion's where a motion carries the op out.
function ends(found, fn, op, feats) {
  const own = op.split(':')[0].replaceAll('-', '_')
  const read = [...reached(found, guard(found, fn))].flatMap((f) => [...found.bodies.get(f).reads])
  const authority = (end) => AUTHORITY.has(end) || (end === MOTION && carried(found, op))
  return [...new Set(read.map((r) => r.split('.')[0]))].filter((end) => feats.has(end) && end !== own && !authority(end))
}

// Each op's ends from the guards the SQL check reads: op, end, then the
// guards reading it, each sorted, so the file is the same on every run.
export function derive(found, feats) {
  const flows = {}
  for (const g of guards(found)) {
    if (!g.fn) {
      continue
    }
    for (const end of ends(found, g.fn, g.op, feats)) {
      const op = (flows[g.op] ??= {})
      op[end] = [...new Set([...(op[end] ?? []), g.fn])].sort()
    }
  }
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]))
  return sorted(Object.fromEntries(Object.entries(flows).map(([op, e]) => [op, sorted(e)])))
}

// Where an op's registered ends differ from those it binds
// (architecture.md, "Permission propagation"). A binding registers one
// end alone: the feat its member names, where it names one its graft
// joins, or else the one such feat its function reads; and it binds that
// end only where its function reads a record of it. One reading no feat
// its graft joins, one naming a feat it does not read, and one whose
// member names no feat while it reads two are each refused, as
// registering an end it does not bind. An op a graft guards, registers a
// power for or registers an end of, its own or a feat's, binds an end it
// does not register where its guards read any feat a graft guarding it
// joins that no binding of it registers, its record's own among them, so
// no graft leaves the end that matters unregistered by registering
// another in its place, by a function reading both, or by guarding a
// feat's op and registering nothing; only the members' and the workers'
// may go unregistered, where each graft whose guards on the op read them
// declares it names one, never another graft's declaration in its
// place, the ends of a
// feat's op `tools/guarded.mjs` lists, until it registers one, and those
// of an op it lists apart as holding no power of its own, a graft's own
// or a feat's a motion carries out, whose ends core's guard on the power
// would never judge. A graft's own op on the feats' list is refused, so
// no graft command is exempted silently, and so is one listed apart that
// holds a power or is a feat's op no motion carries out.
export function registered(found, flows, feats, pending = new Set(), unpowered = new Map()) {
  const out = []
  const grafted = (owner) => typeof owner === 'string' && owner.includes('-')
  const joins = (graft) => new Set(graft.split('-'))
  const read = (b) => ends(found, b.fn, b.op, feats).filter((end) => joins(b.owner).has(end))
  const named = (b) => joins(b.owner).has(b.member)
  const end = (b) => {
    const r = read(b)
    return named(b) ? (r.includes(b.member) ? b.member : null) : r.length === 1 ? r[0] : null
  }
  for (const b of found.bindings ?? []) {
    const r = read(b)
    const at = `${b.at ?? b.owner}: ${b.op} registers the end ${b.member} by ${b.fn}`
    if (!r.length) {
      out.push(`${at}, which reads no record of a feat ${b.owner} joins, so it binds none: read the end's circle through the published query of the feat whose record it binds`)
    } else if (named(b) && !r.includes(b.member)) {
      out.push(`${at}, which reads ${r.join(' and ')} and no record of ${b.member}, so it binds none there: read ${b.member}'s circle through ${b.member}'s published query`)
    } else if (!named(b) && r.length > 1) {
      out.push(`${at}, which reads ${r.join(' and ')}, so which end it binds is not one: read only the published query of the feat whose record it binds`)
    }
  }
  const owners = new Map()
  const own = (op, owner) => grafted(owner) && (owners.get(op) ?? owners.set(op, new Set()).get(op)).add(owner)
  for (const p of (found.powers ?? []).filter((p) => p.graft)) own(p.op, p.owner)
  for (const g of guards(found)) own(g.op, g.owner)
  const registers = (op) => (found.bindings ?? []).some((b) => b.op === op) || (found.powers ?? []).some((p) => p.graft && p.op === op)
  const guarded = (op) => guards(found).some((g) => g.op === op && grafted(g.owner))
  const graftOwn = (op) => grafted(op.split(':')[0])
  for (const op of pending) {
    if (graftOwn(op)) {
      out.push(`${op} is listed in ${GUARDED} with the feats' ops, and it is a graft's own: register each end it binds by circle_person.register_binding, or, where it holds no power of its own, list it in unpowered with why`)
    } else if (!guarded(op)) {
      out.push(`${op} is listed in ${GUARDED}, and no graft guards it: drop it from the list`)
    } else if (registers(op)) {
      out.push(`${op} is listed in ${GUARDED}, and a graft registers an end or a power for it, so it registers each end it binds: drop it from the list`)
    }
  }
  for (const op of unpowered.keys()) {
    if (!graftOwn(op) && !carried(found, op)) {
      out.push(`${op} is listed in ${GUARDED} as unpowered, and it is a feat's op no motion carries out, not a graft's own: list it with the feats' ops, or register each end it binds`)
    } else if ((found.powers ?? []).some((p) => p.op === op)) {
      out.push(`${op} is listed in ${GUARDED} as unpowered, and it holds a power, so core's guard judges each end it registers: register each end it binds and drop it from the list`)
    } else if ((found.bindings ?? []).some((b) => b.op === op)) {
      out.push(`${op} is listed in ${GUARDED} as unpowered, and a graft registers an end for it: drop it from the list`)
    } else if (!guarded(op)) {
      out.push(`${op} is listed in ${GUARDED} as unpowered, and no graft guards it: drop it from the list`)
    }
  }
  const exempt = (op) => !registers(op) && ((pending.has(op) && !graftOwn(op)) || unpowered.has(op))
  for (const [op, by] of owners) {
    const joined = new Set([...by].flatMap((g) => [...joins(g)]))
    const bound = new Set((found.bindings ?? []).filter((b) => b.op === op).map(end).filter(Boolean))
    const declared = new Set((found.unbound ?? []).filter((u) => u.op === op).map((u) => u.owner))
    const readers = (end) => [...new Set(guards(found).filter((g) => g.op === op && g.fn && by.has(g.owner) && joins(g.owner).has(end) && ends(found, g.fn, op, feats).includes(end)).map((g) => g.owner))]
    const member = (end) => MEMBERS.has(end) && readers(end).length > 0 && readers(end).every((g) => declared.has(g))
    const left = Object.keys(flows[op] ?? {}).filter((end) => joined.has(end) && !bound.has(end) && !member(end))
    if (left.length && !exempt(op)) {
      const by = [...new Set(left.flatMap((end) => flows[op][end]))].join(', ')
      out.push(`${op} binds ${left.join(' and ')}, read by ${by}, and registers ${bound.size ? [...bound].join(' and ') : 'no end'}: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`)
    }
  }
  return out.sort()
}

// Where an op with a power would be judged over a circle its payload
// names (architecture.md, "Permission propagation"): it registers no
// owning resolver (`circle_person.register_owning`), is not the root's by
// design (`circle.register_rootward`) and `named`, `tools/owned.mjs`'s
// list, does not hold it as making a record or keyed by a circle. A
// listed op that registers a resolver, is the root's or holds no power is
// refused too, so the list says only what is so.
export function owned(found, named = new Map()) {
  const out = []
  const powers = new Map((found.powers ?? []).map((p) => [p.op, p]))
  const owning = new Set((found.owning ?? []).map((o) => o.op))
  const rootward = new Set((found.rootward ?? []).map((r) => r.op))
  for (const [op, p] of powers) {
    if (!owning.has(op) && !rootward.has(op) && !named.has(op)) {
      out.push(`${p.path ?? p.owner}: ${op} needs ${p.power} and registers no owning resolver, so its power would be judged over the circle its payload names: register how it reads its record's circle from the record by circle_person.register_owning, or, where it makes a record or its record is a circle or keyed by one, list it in ${OWNED} with why`)
    }
  }
  for (const op of named.keys()) {
    if (!powers.has(op)) {
      out.push(`${op} is listed in ${OWNED}, and it holds no power, so core's guard on the power never judges it: drop it from the list`)
    } else if (owning.has(op)) {
      out.push(`${op} is listed in ${OWNED}, and it registers an owning resolver, so it is judged over its record's own circle: drop it from the list`)
    } else if (rootward.has(op)) {
      out.push(`${op} is listed in ${OWNED}, and it is the root's by design, so it is judged over the root: drop it from the list`)
    }
  }
  return out.sort()
}

// What the guards read, from the tree's SQL. A tree the SQL check refuses
// is one whose guards it may not have read whole, so its refusals are
// this check's too.
export async function read(repo) {
  const known = new Set(['cella'])
  for (const dir of ['apps/org/feats', 'apps/org/grafts', 'apps/org/core/feats', 'apps/org/core/grafts', 'apps/org/core']) {
    for (const e of existsSync(join(repo, dir)) ? readdirSync(join(repo, dir)) : []) {
      known.add(e.replaceAll('-', '_'))
    }
  }
  const found = { powers: [], guards: [], cites: [], stances: [], puts: [], personal: [], impersonal: [], columns: [], foreign: [], follows: [] }
  const errors = await checkSql(repo, ['apps/org'], known, found)
  const flows = derive(found, feats(repo))
  return { flows, errors, registered: registered(found, flows, feats(repo), ...(await listed(repo))), owned: owned(found, await unowned(repo)) }
}

// The ops the repository checked lists as holding a power and registering
// no owning resolver, each with why (`tools/owned.mjs`), none where it
// holds no list.
async function unowned(repo) {
  const file = join(repo, OWNED)
  return existsSync(file) ? ((await import(`${pathToFileURL(file).href}?${statSync(file).mtimeMs}`)).named ?? new Map()) : new Map()
}

// The ops the repository checked lists as guarded and registering no end
// yet, the feats' and apart the grafts' that hold no power of their own
// (`tools/guarded.mjs`), none where it holds no list.
async function listed(repo) {
  const file = join(repo, GUARDED)
  const list = existsSync(file) ? await import(`${pathToFileURL(file).href}?${statSync(file).mtimeMs}`) : {}
  return [list.pending ?? new Set(), list.unpowered ?? new Map()]
}

// Where a recorded file and what the guards read part: each op and end
// one has and the other lacks, and each end whose guards differ.
export function compare(recorded, flows) {
  const out = []
  const said = (guards) => guards.join(', ')
  for (const op of new Set([...Object.keys(recorded), ...Object.keys(flows)])) {
    const was = recorded[op] ?? {}
    const now = flows[op] ?? {}
    for (const end of new Set([...Object.keys(was), ...Object.keys(now)])) {
      if (!was[end]) {
        out.push(`${op} binds ${end}, read by ${said(now[end])}, which ${FILE} does not name`)
      } else if (!now[end]) {
        out.push(`${op} binds ${end} in ${FILE}, which no guard on it reads now`)
      } else if (said(was[end]) !== said(now[end])) {
        out.push(`${op} binds ${end}, read by ${said(now[end])}, which ${FILE} says ${said(was[end])} read`)
      }
    }
  }
  return out.sort()
}

async function main(argv) {
  const check = argv.includes('--check')
  const repo = argv.filter((a) => !a.startsWith('--'))[0] ?? join(fileURLToPath(import.meta.url), '../..')
  const file = join(repo, FILE)
  const { flows, errors, registered, owned } = await read(repo)
  if (errors.length) {
    console.error(errors.join('\n'))
    console.error(`flows: ${errors.length} refused by the SQL check`)
    process.exit(1)
  }
  if (registered.length) {
    console.error(registered.join('\n'))
    console.error(`flows: ${registered.length} ops register ends other than those they bind (architecture.md, "Permission propagation")`)
    process.exit(1)
  }
  if (owned.length) {
    console.error(owned.join('\n'))
    console.error(`flows: ${owned.length} ops would judge their power over a circle their payload names (architecture.md, "Permission propagation")`)
    process.exit(1)
  }
  const count = `${Object.keys(flows).length} ops bind ${Object.values(flows).reduce((n, e) => n + Object.keys(e).length, 0)} ends`
  if (check) {
    if (!existsSync(file)) {
      console.error(`${FILE} is missing: \`cella flows\` writes what the guards read`)
      process.exit(1)
    }
    const differ = compare(JSON.parse(readFileSync(file, 'utf8')), flows)
    if (differ.length) {
      console.error(differ.join('\n'))
      console.error(`flows: ${differ.length} differ from what the guards read; \`cella flows\` writes it again (architecture.md, "Permission propagation")`)
      process.exit(1)
    }
    console.log(`flows: ${count}, as the guards read`)
    return
  }
  writeFileSync(file, `${JSON.stringify(flows, null, 2)}\n`)
  console.log(`flows: ${count}`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main(process.argv.slice(2))
}
