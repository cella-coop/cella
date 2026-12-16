// cella flows: what a command binds, derived from what its guards read
// (_corpus/doc/architecture.md, "Permission propagation"). A link binds an end where
// a guard on its op reads it: an op's ends are the feats whose relations
// its guards read, each guard's body followed through the functions it
// calls by a qualified name, every overload of each, and through the
// views it reads, but the op's own slice, and the circles and the
// people, which every guard reads to judge authority and no graft joins.
// A guard motion's register functions attach binds on every op they
// attach it to, as its literal row would. A bare name reaches only the catalog: a slice makes a function only in
// its own schema and sets no search_path but the catalog's, which the
// SQL check refuses, and its refusals are this tool's. They are written
// to `apps/org/flows.json`, which is committed: each op a guard binds an
// end of, each end and the guards that read it. With --check it refuses a
// file that differs from what the guards read, naming the op and the end
// gained or lost, or the guards that read it now; without, it writes the
// file.
//
//   node tools/flows.mjs [--check] [<repo>]

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkSql } from './sql-check.mjs'

export const FILE = 'apps/org/flows.json'

// What a guard reads to judge authority, never a record it binds: core's
// circles and people, which feat-check refuses a graft joining.
const AUTHORITY = new Set(['circle', 'person'])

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

// Every guard on an op: each registered as a literal row, and each that
// motion's register functions attach (motion/server/drivers/pg/
// 005-action.sql, 003-cites.sql), whichever file came first: a guard on
// what a motion asks to motion:motion:propose and every op listed as
// putting a motion, and a guard covering cited writes to every op listed
// as citing one.
function guards(found) {
  const puts = ['motion:motion:propose', ...(found.puts ?? []).map((p) => p.op)]
  const cites = (found.cites ?? []).map((c) => c.op)
  return [
    ...found.guards,
    ...(found.asks ?? []).flatMap((g) => puts.map((op) => ({ ...g, op }))),
    ...(found.covers ?? []).flatMap((g) => cites.map((op) => ({ ...g, op }))),
  ]
}

// Each op's ends from the guards the SQL check reads: op, end, then the
// guards reading it, each sorted, so the file is the same on every run.
export function derive(found, ends) {
  const flows = {}
  for (const g of guards(found)) {
    if (!g.fn) {
      continue
    }
    const own = g.op.split(':')[0].replaceAll('-', '_')
    const read = [...reached(found, guard(found, g.fn))].flatMap((f) => [...found.bodies.get(f).reads])
    for (const end of new Set(read.map((r) => r.split('.')[0]))) {
      if (!ends.has(end) || end === own || AUTHORITY.has(end)) {
        continue
      }
      const op = (flows[g.op] ??= {})
      op[end] = [...new Set([...(op[end] ?? []), g.fn])].sort()
    }
  }
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]))
  return sorted(Object.fromEntries(Object.entries(flows).map(([op, e]) => [op, sorted(e)])))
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
  return { flows: derive(found, feats(repo)), errors }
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
  const { flows, errors } = await read(repo)
  if (errors.length) {
    console.error(errors.join('\n'))
    console.error(`flows: ${errors.length} refused by the SQL check`)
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
