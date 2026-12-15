// events: every domain event carries a version, and every version ever
// written is frozen (_corpus/doc/architecture.md, "Domain events over
// time"). A slice's `Event`, in its shared/models, is a union of its
// domain events, each told by its `type`; beside it, in the same module,
// its `versions` gives each `type` its version, a literal number. Each
// event's shape at its version, its members but `type` as the compiler
// sees them, a named type's members spelled out as `cella check public`
// spells a request's, is fingerprinted member by member into
// `apps/org/events.json`, keyed by `<slice>:<type>` and then by version,
// which is committed and keeps every version ever recorded. With --check
// it refuses an event with no version, a version not a literal number,
// a `versions` with no `Event` beside it or naming no event of its, an
// event or a version recorded and no longer declared, a version whose
// shape is not the one recorded, and one not yet recorded, a `versions`
// with no `upcasters` beside it, and a slice declaring versions whose
// `_tests/conformance.test.ts` replays no fixture log through its chain
// (`replays`); without, it
// records a new event or version beside the old, and refuses as --check
// does what changed or went. `feat-check` runs the check, and `cella
// public` records.
//
// The log keeps the version each event was written at: the notary stamps
// an entry with the versions its op's slices register by
// `cella.lets_version(op, event, version)` in their pg driver's SQL, and
// a slice's `replay` upcasts each event from it. With --check it also
// refuses a slice declaring `versions` whose module's `replay` calls
// no `upcast`; a registration not of literals, of an op not the
// registering slice's own (a graft's, one of a feat it joins, or one
// whose fold it registers, as `cella.lets_fold` names it), of an
// event no slice it may name versions (its own, a joined feat's, or,
// above core, a core feat's its fold makes, as an upload's stores core's
// blob, where none of its own is so named), or at a version not the latest
// `apps/org/events.json` records; one op's event registered twice; and
// a versioned event no op registers, but `erased`, which a replay makes
// from an erasure's `$erasure` marker and no command writes.
//
//   node tools/events.mjs [--check] [<repo>]

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compiler, hash, members, owner } from './public.mjs'

export const FILE = 'apps/org/events.json'

// The slices whose models may declare domain events.
const ROOTS = ['apps/org/feats', 'apps/org/grafts', 'apps/org/core/feats', 'apps/org/core/grafts']

// Each slice's models modules, outside its tests.
function models(repo) {
  const out = []
  for (const root of ROOTS) {
    for (const slice of existsSync(join(repo, root)) ? readdirSync(join(repo, root)) : []) {
      const dir = join(repo, root, slice, 'shared/models')
      for (const f of existsSync(dir) ? readdirSync(dir) : []) {
        if (f.endsWith('.ts') && !f.endsWith('.test.ts')) {
          out.push(join(dir, f))
        }
      }
    }
  }
  return out.sort()
}

// What the slices' models say: each event's version and its shape's
// fingerprint, keyed `<slice>:<type>`, and what is wrong with them.
export function read(repo) {
  const ts = compiler()
  const files = models(repo)
  const config = existsSync(join(repo, 'tsconfig.json')) ? ts.readConfigFile(join(repo, 'tsconfig.json'), ts.sys.readFile).config : {}
  const options = ts.parseJsonConfigFileContent(config ?? {}, ts.sys, repo).options
  const program = ts.createProgram(files, { ...options, noEmit: true })
  const checker = program.getTypeChecker()
  const events = {}
  const problems = []
  for (const path of files) {
    const sf = program.getSourceFile(path)
    const module = sf && checker.getSymbolAtLocation(sf)
    if (!module) {
      continue
    }
    const at = relative(repo, path).split(sep).join('/')
    const slice = owner(path)
    // Each name declared here, never one another module of the slice
    // declares and this one re-exports, as its models' index does.
    const exports = new Map(
      checker
        .getExportsOfModule(module)
        .map((e) => [e.getName(), e.getFlags() & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(e) : e])
        .filter(([, e]) => e.declarations?.some((d) => d.getSourceFile() === sf)),
    )
    const event = exports.get('Event')
    const versions = exports.get('versions')
    if (!event && !versions) {
      continue
    }
    if (!event) {
      problems.push(`${at}: declares \`versions\` with no \`Event\` beside it: a slice's versions sit in the module that declares its domain events`)
      continue
    }
    // Its chain: its upcasters beside its versions, and its conformance
    // test replaying a fixture log through them into its evolve.
    if (versions && !exports.get('upcasters')) {
      problems.push(`${at}: declares \`versions\` with no \`upcasters\` beside it: a slice's upcasters sit beside its versions, \`Object.freeze({})\` while every event is at v1`)
    }
    const conformance = join(dirname(path), '../../_tests/conformance.test.ts')
    if (versions && !(existsSync(conformance) && /\breplays\(/.test(readFileSync(conformance, 'utf8')))) {
      problems.push(
        `${relative(repo, conformance).split(sep).join('/')}: ${slice} declares versions, and its conformance test replays no fixture log through its upcaster chain: call \`replays\` from @cella/org-models over a log holding each of its domain events at every version`,
      )
    }
    // Each variant of the union, by each `type` it takes: one that takes
    // two, as `{ type: 'approved' | 'refused'; … }`, is two events of one
    // shape.
    const node = event.declarations?.[0]
    const whole = checker.getDeclaredTypeOfSymbol(event)
    const shapes = new Map()
    for (const variant of whole.isUnion() ? whole.types : [whole]) {
      const tag = variant.getProperty('type')
      const tagType = tag && checker.getTypeOfSymbolAtLocation(tag, node)
      const names = tagType ? (tagType.isUnion() ? tagType.types : [tagType]).filter((t) => t.isStringLiteral()).map((t) => t.value) : []
      if (!names.length) {
        problems.push(`${at}: an event of ${slice}'s \`Event\` takes no literal \`type\`, so it cannot be told apart or given a version`)
        continue
      }
      const prints = Object.fromEntries(members(ts, checker, variant, node).filter(([m]) => m !== 'type').map(([m, spelled]) => [m, hash(spelled)]))
      for (const name of names) {
        shapes.set(name, prints)
      }
    }
    // Its versions, each a literal number, `as const`.
    const declared = new Map()
    const bad = new Set()
    if (versions) {
      const type = checker.getTypeOfSymbolAtLocation(versions, versions.declarations?.[0] ?? node)
      for (const p of checker.getPropertiesOfType(type)) {
        const t = checker.getTypeOfSymbolAtLocation(p, versions.declarations?.[0] ?? node)
        if (!t.isNumberLiteral() || !Number.isInteger(t.value) || t.value < 1) {
          bad.add(p.getName())
          problems.push(`${at}: ${slice}'s version of ${p.getName()} is ${checker.typeToString(t)}, not a literal whole number from 1: declare \`versions\` \`as const satisfies Versions<Event>\``)
          continue
        }
        declared.set(p.getName(), t.value)
      }
    }
    for (const name of [...declared.keys(), ...bad]) {
      if (!shapes.has(name)) {
        problems.push(`${at}: ${slice}'s \`versions\` names ${name}, which is no event of its \`Event\``)
      }
    }
    // Its replay upcasts each event from the version its entry was
    // written at, so the log's versions are read where it is replayed.
    const replay = sf.statements.find((st) => ts.isFunctionDeclaration(st) && st.name?.getText(sf) === 'replay')
    if (versions && !(replay?.body && /\bupcast\s*(<[^>]*>)?\s*\(/.test(replay.body.getText(sf)))) {
      problems.push(`${at}: ${slice} declares \`versions\`, and its \`replay\` beside them calls no \`upcast\`: run each event through \`upcast(versions, upcasters, event, from)\`, \`from\` the version its entry was written at (\`entry.v\`), before evolve (architecture.md, "Domain events over time")`)
    }
    for (const [name, prints] of shapes) {
      const v = declared.get(name)
      if (v === undefined) {
        if (!bad.has(name)) {
          problems.push(`${at}: ${slice}'s domain event ${name} carries no version: give it one in its \`versions\` (architecture.md, "Domain events over time")`)
        }
        continue
      }
      events[`${slice}:${name}`] = { version: v, members: prints, at }
    }
  }
  return { events: Object.fromEntries(Object.entries(events).sort()), problems }
}

// What changed between the recorded versions and today's: an event or a
// version that went, a version whose shape changed, each of which is
// frozen once written; and what is new, which is recorded.
export function compare(recorded, now) {
  const broken = []
  const added = []
  const frozen = '(architecture.md, "Domain events over time")'
  for (const [key, versions] of Object.entries(recorded)) {
    const is = now[key]
    if (!is) {
      broken.push(`${key} is recorded and no longer declared: every version ever written is frozen, and the replay reads it ${frozen}`)
      continue
    }
    for (const [v, was] of Object.entries(versions)) {
      if (Number(v) > is.version) {
        broken.push(`${key} is recorded at v${v}, but ${is.at} declares v${is.version}: a version never goes ${frozen}`)
      } else if (Number(v) === is.version) {
        for (const m of Object.keys(was)) {
          if (!(m in is.members)) {
            broken.push(`${key} v${v} lost ${m}: a new shape is a new version, never an edit ${frozen}`)
          } else if (is.members[m] !== was[m]) {
            broken.push(`${key} v${v} changed ${m}: a new shape is a new version, never an edit ${frozen}`)
          }
        }
        for (const m of Object.keys(is.members)) {
          if (!(m in was)) {
            broken.push(`${key} v${v} gained ${m}: a new shape is a new version, never an edit ${frozen}`)
          }
        }
      }
    }
  }
  for (const [key, is] of Object.entries(now)) {
    if (!recorded[key]?.[is.version]) {
      added.push(`${key} v${is.version}`)
    }
  }
  return { broken, added }
}

// The record with what is new added beside what it kept.
export function record(recorded, now) {
  const out = structuredClone(recorded)
  for (const [key, is] of Object.entries(now)) {
    out[key] ??= {}
    out[key][is.version] ??= Object.fromEntries(Object.entries(is.members).sort())
  }
  return Object.fromEntries(Object.entries(out).sort())
}

// The event a replay makes from an erasure's `$erasure` marker, which no
// command writes, so no op registers it.
const ERASED = 'erased'

// Each `cella.lets_version(op, event, version)` of each slice's pg
// driver, by the slice and its kind, and what is wrong with them: one not
// of literals, of an op not its own, of an event of no slice it may name,
// at a version not the latest recorded, or registered twice; and each
// versioned event no op registers.
export function registrations(repo, recorded, events) {
  const problems = []
  const found = new Set()
  const seen = new Map()
  const latest = (key) => (recorded[key] ? Math.max(...Object.keys(recorded[key]).map(Number)) : undefined)
  // The core feats, whose events a slice above core may register.
  const core = existsSync(join(repo, 'apps/org/core/feats')) ? readdirSync(join(repo, 'apps/org/core/feats')).sort() : []
  const above = new Set(['apps/org/feats', 'apps/org/grafts'])
  for (const root of ROOTS) {
    const graft = root.endsWith('grafts')
    for (const slice of existsSync(join(repo, root)) ? readdirSync(join(repo, root)).sort() : []) {
      const dir = join(repo, root, slice, 'server/drivers/pg')
      const sql = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.sql')).sort() : []
      // The ops of another slice whose fold this one registers as its own,
      // as core's circle-policy folds the motion feat's adoption, which the
      // motion feat's write extends with it: their entries carry its events
      // too.
      const folded = new Set(
        sql.flatMap((f) =>
          [...readFileSync(join(dir, f), 'utf8').replace(/--[^\n]*/g, '').matchAll(/cella\.lets_fold\s*\(\s*'([^']+)'\s*,\s*\d+\s*,\s*'[^']*'\s*,\s*'([^']+)'\s*\)/g)]
            .filter((m) => m[2] === slice)
            .map((m) => m[1]),
        ),
      )
      for (const f of sql) {
        const at = `${root}/${slice}/server/drivers/pg/${f}`
        const text = readFileSync(join(dir, f), 'utf8').replace(/--[^\n]*/g, '')
        for (const m of text.matchAll(/cella\.lets_version\s*\(([^)]*)\)/g)) {
          const lit = /^\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*(\d+)\s*$/.exec(m[1])
          if (!lit) {
            problems.push(`${at}: calls cella.lets_version with an argument that is no literal, which the check cannot see: register (op, event, version), each a literal`)
            continue
          }
          const [, op, event, v] = lit
          const version = Number(v)
          const mine = graft ? [slice, ...slice.split('-')] : [slice]
          const extended = !mine.includes(op.split(':')[0]) && folded.has(op)
          if (!mine.includes(op.split(':')[0]) && !extended) {
            problems.push(`${at}: ${slice} registers the version of ${op}, not its own op${graft ? ' nor one of a feat it joins' : ''} nor one whose fold it registers: a slice registers the events its own folds make of an entry`)
            continue
          }
          // Its own events, a graft's as a feat's, or a joined feat's;
          // failing those, a core
          // feat's whose published fold its own calls, as an upload's
          // stores core's blob, where it sits above core. On another
          // slice's op whose fold it registers, its own alone.
          const versioned = (s) => latest(`${s}:${event}`) !== undefined || events[`${s}:${event}`]
          const own = (graft && !extended ? [slice, ...slice.split('-')] : [slice]).filter(versioned)
          const owners = own.length || extended || !above.has(root) ? own : core.filter(versioned)
          if (owners.length !== 1) {
            problems.push(`${at}: ${slice} registers ${event} for ${op}, which ${owners.length ? `is an event of ${owners.join(' and ')} alike` : `is no versioned event of ${graft ? `${slice} nor of a feat it joins` : slice}${above.has(root) ? ' nor of a core feat' : ''}`}: an entry's versions name one event of one slice each`)
            continue
          }
          const key = `${owners[0]}:${event}`
          found.add(key)
          const was = seen.get(`${op} ${event}`)
          if (was) {
            problems.push(`${at}: ${op}'s ${event} is registered twice, here and in ${was}: an op's event has one version`)
          }
          seen.set(`${op} ${event}`, at)
          const last = latest(key)
          if (last !== undefined && version !== last) {
            problems.push(`${at}: registers ${key} at v${version} for ${op}, but apps/org/events.json records v${last} as its latest: register the latest, so each entry is written at it`)
          }
        }
      }
    }
  }
  for (const [key, is] of Object.entries(events)) {
    if (!found.has(key) && key.split(':')[1] !== ERASED) {
      problems.push(`${is.at}: ${key} is a versioned event no op registers: register the version of each event an op makes by cella.lets_version in the pg driver of the slice whose fold makes it, so the notary stamps it on the entry`)
    }
  }
  return problems
}

// Everything the check refuses, as feat-check reports it, and how many
// events it read.
export function check(repo) {
  const file = join(repo, FILE)
  const recorded = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const { events, problems } = read(repo)
  const { broken, added } = compare(recorded, events)
  const errors = [...problems, ...broken]
  if (added.length) {
    errors.push(`${added.join(', ')}: a domain event's version not yet fingerprinted; \`cella public\` records it`)
  }
  errors.push(...registrations(repo, recorded, events))
  return { errors, count: Object.keys(events).length }
}

function main(argv) {
  const repo = argv.filter((a) => !a.startsWith('--'))[0] ?? join(fileURLToPath(import.meta.url), '../..')
  if (argv.includes('--check')) {
    const { errors, count } = check(repo)
    if (errors.length) {
      console.error(errors.join('\n'))
      process.exit(1)
    }
    console.log(`events: ${count} domain events versioned, none changed`)
    return
  }
  const file = join(repo, FILE)
  const recorded = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const { events, problems } = read(repo)
  const { broken, added } = compare(recorded, events)
  const refused = [...problems, ...broken]
  if (refused.length) {
    console.error(refused.join('\n'))
    console.error(`events: ${refused.length} refused`)
    process.exit(1)
  }
  writeFileSync(file, `${JSON.stringify(record(recorded, events), null, 2)}\n`)
  console.log(`events: ${Object.keys(events).length} domain events versioned, ${added.length} recorded`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2))
}
