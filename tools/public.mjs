// cella check public: the public contracts, which only expand
// (_corpus/doc/architecture.md, "V. Evolution"). A domain event or command
// other slices reach is marked public by its feat, in its slice's
// `public`: one another slice guards on (a `cella.guard` row it owns),
// runs as a write of its own (`command(op, …)`, or a graft's `plural(op,
// …)` of another feat's op, one item of its call) or reacts to (`on`). Each public op's request, the
// TypeScript type its feat's `action` reads as the compiler sees it, is fingerprinted member by member into
// `apps/org/public.json`, which is committed. With --check it refuses an
// op others reach that its feat does not mark public, a public op or a
// member of its request that is gone or whose type changed, and one not
// yet recorded; without, it records what expanded, a new op or a new
// member, and refuses as --check does what changed or went. A contract
// that must change contracts by hand, in a commit of its own.
//
//   node tools/public.mjs [--check] [--no-sql] [<repo>]

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { checkSql } from './sql-check.mjs'

export const FILE = 'apps/org/public.json'

// The slice a file belongs to: a feat's or a graft's name, core's too,
// or the plugin's, `<owner>-<host>`.
export function owner(path) {
  const m = path.split(sep).join('/').match(/apps\/org\/(?:core\/)?(?:feats|grafts|plugins)\/([^/]+)\//)
  return m ? m[1] : null
}

const feat = (op) => op.split(':')[0]

function walk(dir, pick, out = []) {
  if (!existsSync(dir)) {
    return out
  }
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) {
      continue
    }
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      walk(p, pick, out)
    } else if (pick(p)) {
      out.push(p)
    }
  }
  return out
}

// The ops other slices guard on, as the SQL check reads their
// registrations, which it holds to literal rows of `cella.guard` and
// literal calls of motion's register functions: a guard row whose owner
// is not the op's feat; and an op a slice lists by `motion.register_cite`,
// `register_put` or `register_stance`, which motion's guards, and the
// guards others register over those lists, judge.
export async function guarded(repo) {
  const known = new Set(['cella'])
  for (const dir of ['apps/org/feats', 'apps/org/grafts', 'apps/org/core/feats', 'apps/org/core/grafts', 'apps/org/core']) {
    for (const e of existsSync(join(repo, dir)) ? readdirSync(join(repo, dir)) : []) {
      known.add(e.replaceAll('-', '_'))
    }
  }
  const found = { powers: [], guards: [], cites: [], stances: [], puts: [], personal: [], impersonal: [], columns: [], foreign: [], follows: [] }
  // A tree the SQL check refuses is one whose guards it may not have
  // read whole, so its refusals are this check's too.
  const errors = await checkSql(repo, ['apps/org'], known, found)
  const out = []
  const reach = (op, by) => {
    if (by && feat(op) !== by) {
      out.push({ op, by, how: 'guards on' })
    }
  }
  for (const g of found.guards) {
    reach(g.op, g.owner)
  }
  for (const c of [...found.cites, ...found.stances, ...found.puts]) {
    reach(c.op, 'motion')
    reach(c.op, c.owner)
  }
  return { reached: out, errors }
}

// The TypeScript compiler, from the tools' own dependencies.
export function compiler() {
  return createRequire(import.meta.url)('typescript')
}

// A type written out whole, as the compiler sees it: a named interface's
// members spelled out, so a change to one changes what it reads.
export function spell(ts, checker, type, at, seen = []) {
  const flags = type.getFlags()
  // A type met again on its own path, as a recursive `Json` is, is
  // spelled as a return to the ancestor it is, by how many steps up.
  if (type.isUnionOrIntersection() || flags & ts.TypeFlags.Object) {
    const back = seen.lastIndexOf(type)
    if (back >= 0) {
      return `↺${seen.length - back}`
    }
    seen = [...seen, type]
  }
  if (type.isUnion()) {
    return `(${type.types.map((t) => spell(ts, checker, t, at, seen)).sort().join(' | ')})`
  }
  if (type.isIntersection()) {
    return `(${type.types.map((t) => spell(ts, checker, t, at, seen)).sort().join(' & ')})`
  }
  if (!(flags & ts.TypeFlags.Object)) {
    return checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation)
  }
  if (checker.isArrayType(type) || checker.isTupleType(type)) {
    // An element's flags too: `[string?]` takes an empty tuple, and
    // `[string | undefined]` does not.
    const args = checker.getTypeArguments(type).map((t) => spell(ts, checker, t, at, seen))
    const readonly = type.symbol?.name === 'ReadonlyArray' || type.target?.readonly ? 'readonly ' : ''
    if (checker.isArrayType(type)) {
      return `${readonly}${args[0]}[]`
    }
    const mark = (f) => (f & ts.ElementFlags.Optional ? '?' : f & ts.ElementFlags.Variable ? '...' : '')
    return `${readonly}[${args.map((a, i) => (mark(type.target.elementFlags[i]) === '...' ? `...${a}` : `${a}${mark(type.target.elementFlags[i])}`)).join(', ')}]`
  }
  if (type.getCallSignatures().length) {
    return checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation)
  }
  return `{ ${members(ts, checker, type, at, seen)
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ')} }`
}

// A type's members, each name (`?` if optional) and its type spelled out.
// A well-known symbol's name, `__@iterator@1380`, carries the id the
// program gave it, which moves as files come and go: it is spelled
// without it, so a request's fingerprint is its own and no other
// file's.
const named = (name) => name.replace(/^(__@[A-Za-z]+)@\d+$/, '$1')
export function members(ts, checker, type, at, seen = []) {
  const props = checker.getPropertiesOfType(type).map((p) => [
    named(p.getName()) + (p.getFlags() & ts.SymbolFlags.Optional ? '?' : ''),
    spell(ts, checker, checker.getTypeOfSymbolAtLocation(p, at), at, seen),
  ])
  const index = checker.getIndexInfosOfType(type).map((i) => [`[${checker.typeToString(i.keyType)}]`, spell(ts, checker, i.type, at, seen)])
  return [...props, ...index].sort((a, b) => (a[0] < b[0] ? -1 : 1))
}

export const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16)

// What the slices' TypeScript says: each slice's `public` ops, the ops
// other slices run or react to, and each `action`'s request by op, read
// in its feat's own slices.
export function read(repo) {
  const ts = compiler()
  const files = walk(join(repo, 'apps/org'), (p) => /(\/ts\/src|\/(feats|grafts)\/[^/]+\/server)\/api\/.*\.ts$/.test(p.split(sep).join('/')))
  const config = ts.readConfigFile(join(repo, 'tsconfig.json'), ts.sys.readFile)
  const options = ts.parseJsonConfigFileContent(config.config ?? {}, ts.sys, repo).options
  const program = ts.createProgram(files, { ...options, noEmit: true })
  const checker = program.getTypeChecker()
  const marked = new Map()
  const reached = []
  const requests = new Map()
  const text = (node) => {
    if (ts.isStringLiteralLike(node)) {
      return node.text
    }
    const t = checker.getTypeAtLocation(node)
    return t.isStringLiteral() ? t.value : null
  }
  // The ops a handler's return type names: a literal, `typeof op`, or
  // `(typeof actions)['op']`.
  const OP = /^[a-z-]+:[a-z-]+:[a-z-]+$/
  const ops = (type) => {
    const out = new Set()
    const met = new Set()
    const walkType = (n) => {
      // An alias of the outcome, `type Closed = Out<op, …>`, read through.
      if (ts.isTypeReferenceNode(n)) {
        let s = checker.getSymbolAtLocation(n.typeName)
        if (s && s.getFlags() & ts.SymbolFlags.Alias) {
          s = checker.getAliasedSymbol(s)
        }
        for (const d of s?.getDeclarations() ?? []) {
          if (ts.isTypeAliasDeclaration(d) && !d.typeParameters && !met.has(d)) {
            met.add(d)
            walkType(d.type)
          }
        }
      }
      if (ts.isLiteralTypeNode(n) || ts.isTypeQueryNode(n)) {
        const t = checker.getTypeFromTypeNode(n)
        for (const u of t.isUnion() ? t.types : [t]) {
          if (u.isStringLiteral() && OP.test(u.value)) {
            out.add(u.value)
          }
        }
      }
      ts.forEachChild(n, walkType)
    }
    walkType(type)
    return out
  }
  // The ops of the writes a function builds, `{ op, request }`, as a
  // published write builder returns them.
  // The functions a call names, each through its import.
  const callees = (call) => {
    let s = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(call.expression) ? call.expression.name : call.expression)
    if (s && s.getFlags() & ts.SymbolFlags.Alias) {
      s = checker.getAliasedSymbol(s)
    }
    return (s?.getDeclarations() ?? [])
      .map((d) => (ts.isVariableDeclaration(d) && d.initializer && ts.isFunctionLike(d.initializer) ? d.initializer : d))
      .filter((fn) => ts.isFunctionLike(fn))
  }
  // The ops a function runs: those its outcome names or its body builds,
  // and those of each function of its own slice it calls, so a write a
  // slice forwards to its handler, bound to a port, still names its op.
  const forwarded = (fn, met = new Set()) => {
    const out = new Set([...(fn.type ? ops(fn.type) : []), ...built(fn)])
    const home = owner(relative(repo, fn.getSourceFile().fileName))
    if (met.has(fn) || !fn.body) {
      return out
    }
    met.add(fn)
    const walk = (n) => {
      if (ts.isCallExpression(n)) {
        for (const g of callees(n)) {
          if (owner(relative(repo, g.getSourceFile().fileName)) === home) {
            forwarded(g, met).forEach((op) => out.add(op))
          }
        }
      }
      ts.forEachChild(n, walk)
    }
    walk(fn.body)
    return out
  }
  const built = (fn) => {
    const out = new Set()
    const walkBody = (n) => {
      for (const op of written(n)?.ops ?? []) {
        out.add(op)
      }
      ts.forEachChild(n, walkBody)
    }
    if (fn.body) {
      walkBody(fn.body)
    }
    return out
  }
  // A write an object literal builds: its op, or each op a builder choosing
  // between them names, as a motion's or a holder's, and the request it signs.
  const written = (node) => {
    if (!ts.isObjectLiteralExpression(node)) {
      return null
    }
    const prop = (name) => node.properties.find((p) => p.name && ts.isIdentifier(p.name) && p.name.text === name)
    const op = prop('op')
    const req = prop('request')
    const value = (p) => (ts.isShorthandPropertyAssignment(p) ? p.name : ts.isPropertyAssignment(p) ? p.initializer : null)
    // An op chosen inline, `motion ? a : b`, or by a name its declaration
    // so initializes, `const op = motion ? a : b`, names both of its
    // literals; one a parameter carries names none here, as its callers
    // name it.
    const v = op && value(op)
    const e = v && initial(v)
    const literals = !e ? [] : ts.isConditionalExpression(e) ? [e.whenTrue, e.whenFalse].map((b) => checker.getTypeAtLocation(b)) : [checker.getTypeAtLocation(v)]
    const ops = literals.every((l) => l.isStringLiteral() && OP.test(l.value)) ? literals.map((l) => l.value) : []
    return req && value(req) && ops.length ? { ops, request: value(req) } : null
  }
  // The slices the packages mount: each `slice` its package's `./api`
  // exports, and each namespace part's, as the registry mounts them.
  const mounted = new Set()
  const sliceOf = (module) => {
    for (const e of module ? checker.getExportsOfModule(module) : []) {
      const s = e.getFlags() & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(e) : e
      if (e.getName() === 'slice') {
        for (const d of s.getDeclarations() ?? []) {
          if (ts.isVariableDeclaration(d) && d.initializer && ts.isObjectLiteralExpression(d.initializer)) {
            mounted.add(d.initializer)
          }
        }
      } else if (s.getFlags() & ts.SymbolFlags.ValueModule && s !== module) {
        for (const p of checker.getExportsOfModule(s).filter((x) => x.getName() === 'slice')) {
          const ps = p.getFlags() & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(p) : p
          for (const d of ps.getDeclarations() ?? []) {
            if (ts.isVariableDeclaration(d) && d.initializer && ts.isObjectLiteralExpression(d.initializer)) {
              mounted.add(d.initializer)
            }
          }
        }
      }
    }
  }
  for (const manifest of walk(join(repo, 'apps/org'), (p) => p.endsWith('package.json'))) {
    // Its `./api`, or each target a conditional one names.
    const leaves = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(leaves) : [])
    for (const api of leaves(JSON.parse(readFileSync(manifest, 'utf8')).exports?.['./api'])) {
      const sf = program.getSourceFile(join(dirname(manifest), api))
      if (sf) {
        sliceOf(checker.getSymbolAtLocation(sf))
      }
    }
  }
  const exported = (o) => mounted.has(o)
  // A shorthand property, `{ actions }`, is initialized as the name it holds.
  const shorthand = (p, depth) => {
    let s = checker.getShorthandAssignmentValueSymbol(p)
    if (s && s.getFlags() & ts.SymbolFlags.Alias) {
      s = checker.getAliasedSymbol(s)
    }
    const d = s?.getDeclarations()?.[0]
    return d && ts.isVariableDeclaration(d) && d.initializer ? initial(d.initializer, depth + 1) : p.name
  }
  // What an expression is initialized to: a name through its declaration,
  // its import followed; `a.b` through `a`'s object literal, its shorthand
  // properties followed too.
  const initial = (e, depth = 0) => {
    while (ts.isNonNullExpression(e) || ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e)) {
      e = e.expression
    }
    if (depth > 16) {
      return e
    }
    if (ts.isIdentifier(e)) {
      let s = checker.getSymbolAtLocation(e)
      if (s && s.getFlags() & ts.SymbolFlags.Alias) {
        s = checker.getAliasedSymbol(s)
      }
      const d = s?.getDeclarations()?.[0]
      return d && (ts.isVariableDeclaration(d) || ts.isPropertyAssignment(d)) && d.initializer
        ? initial(d.initializer, depth + 1)
        : d && ts.isShorthandPropertyAssignment(d)
          ? shorthand(d, depth)
          : e
    }
    if (ts.isPropertyAccessExpression(e)) {
      const o = initial(e.expression, depth + 1)
      const p = ts.isObjectLiteralExpression(o) && o.properties.find((x) => x.name?.getText() === e.name.text)
      return p && ts.isPropertyAssignment(p) ? initial(p.initializer, depth + 1) : p && ts.isShorthandPropertyAssignment(p) ? shorthand(p, depth) : e
    }
    return e
  }
  // An op's request as one place reads it, member by member.
  const request = (op, type, node, path, sf) => {
    const flat = type.getFlags() & ts.TypeFlags.Object && !checker.isArrayType(type) ? members(ts, checker, type, node) : [['', spell(ts, checker, type, node)]]
    const at = `${path}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`
    requests.set(op, [...(requests.get(op) ?? []), { at, members: Object.fromEntries(flat.map(([k, v]) => [k.replace(/\?$/, ''), hash(`${k} ${v}`)])) }])
  }
  for (const sf of program.getSourceFiles()) {
    const path = relative(repo, sf.fileName)
    const slice = owner(path)
    if (!slice || path.includes('node_modules') || !/(\/ts|\/(feats|grafts)\/[^/]+)\/(src|client|server|shared)\//.test(path)) {
      continue
    }
    const visit = (node) => {
      // A slice's `public`, in the slice it exports, which the shell mounts.
      if (ts.isPropertyAssignment(node) && node.name.getText(sf) === 'public' && ts.isArrayLiteralExpression(node.initializer) && exported(node.parent)) {
        for (const el of node.initializer.elements) {
          const op = text(el)
          if (op) {
            marked.set(op, [...(marked.get(op) ?? []), path])
          }
        }
      }
      if (ts.isPropertyAssignment(node) && node.name.getText(sf) === 'on' && ts.isObjectLiteralExpression(node.initializer)) {
        for (const p of node.initializer.properties) {
          const op = p.name && (ts.isStringLiteralLike(p.name) ? p.name.text : ts.isComputedPropertyName(p.name) ? text(p.name.expression) : null)
          if (op && feat(op) !== slice) {
            reached.push({ op, by: slice, how: 'reacts to' })
          }
        }
      }
      // A plugin's effect, `on(op, run)`, hooks its host's op.
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'on' && node.arguments.length === 2 && /\/plugins\//.test(path)) {
        const op = text(node.arguments[0])
        if (op && feat(op) !== slice) {
          reached.push({ op, by: slice, how: 'hooks' })
        }
      }
      // A graft's plural action of another feat's op, as bill-transaction
      // serves bill's approve: its command takes a list, and its request
      // is one item. A slice's plural action of its own op is read by its
      // handler's write.
      const many = ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'plural' && feat(text(node.arguments[0]) ?? slice) !== slice
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && (node.expression.text === 'command' || many) && node.arguments.length >= 3) {
        const op = text(node.arguments[0])
        if (op && feat(op) !== slice) {
          reached.push({ op, by: slice, how: 'runs' })
        }
        if (op) {
          const sig = checker.getResolvedSignature(node)
          const handler = sig && sig.getParameters()[2]
          const fn = handler && checker.getTypeOfSymbolAtLocation(handler, node)
          const param = fn && fn.getCallSignatures()[0]?.getParameters()[0]
          if (param) {
            const taken = checker.getTypeOfSymbolAtLocation(param, node)
            const item = many && checker.isArrayType(taken) ? checker.getTypeArguments(taken)[0] : taken
            request(op, item, node, path, sf)
          }
        }
      }
      // A handler, `(input: I, deps): Out<op, …>`, reads the request of each
      // op its outcome's type names, wherever it is written: some feats'
      // ops are run by a graft's handler.
      // A write, `{ op, request }`, the request it signs.
      const w = written(node)
      for (const op of w?.ops ?? []) {
        request(op, checker.getTypeAtLocation(w.request), node, path, sf)
      }
      if (ts.isFunctionLike(node) && node.type && node.parameters.length && !ts.isFunctionTypeNode(node)) {
        for (const op of ops(node.type)) {
          request(op, checker.getTypeAtLocation(node.parameters[0]), node, path, sf)
          if (feat(op) !== slice) {
            reached.push({ op, by: slice, how: 'runs' })
          }
        }
      }
      // A plugin's effect calling one of its owner's published writes,
      // `call(owner.collections.x.actions.create, …)`: the action it names.
      if (ts.isCallExpression(node) && /\/plugins\//.test(path)) {
        for (const arg of node.arguments) {
          // Followed through the slice's initializer, property by property,
          // since a `Slice`'s type reads its actions as a record.
          const init = initial(arg)
          if (ts.isCallExpression(init) && ts.isIdentifier(init.expression) && init.expression.text === 'command' && init.arguments.length) {
            const op = text(init.arguments[0])
            if (op && feat(op) !== slice) {
              reached.push({ op, by: slice, how: 'calls' })
            }
          }
        }
      }
      // A call of another slice's handler, a published write run directly,
      // or through the wrappers its own slice forwards it by.
      if (ts.isCallExpression(node)) {
        for (const fn of callees(node)) {
          if (owner(relative(repo, fn.getSourceFile().fileName)) !== slice) {
            for (const op of forwarded(fn)) {
              if (feat(op) !== slice) {
                reached.push({ op, by: slice, how: 'runs' })
              }
            }
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }
  return { marked, reached, requests }
}

// The fingerprints of what the slices declare public, and what is wrong
// with them: an op others reach and its feat leaves unmarked, a mark
// outside the op's own feat, one with no action of its feat to read, and
// a request its feat's actions read differently.
export async function fingerprint(repo, { noSql = false } = {}) {
  const { marked, reached: own, requests } = read(repo)
  // With --no-sql, as `cella check --no-sql`, the SQL is not read, and
  // only the TypeScript's reaches count.
  const sql = noSql ? { reached: [], errors: [] } : await guarded(repo)
  const reached = [...own, ...sql.reached]
  const problems = sql.errors.map((e) => `the SQL check refuses it, so its guards may be read in part: ${e}`)
  const prints = {}
  for (const [op, at] of marked) {
    for (const path of at) {
      if (owner(path) !== feat(op)) {
        problems.push(`${path} marks ${op} public, which is ${feat(op)}'s to mark`)
      }
    }
    // Its feat's own reading where it has one; another slice may sign a
    // narrower request, which its feat takes.
    const all = requests.get(op) ?? []
    const own = all.filter((r) => owner(r.at) === feat(op))
    const reads = own.length ? own : all
    if (!reads.length) {
      problems.push(`${op} is marked public, but no action or handler reads it, so it has no request to fingerprint`)
      continue
    }
    // Every place that reads it reads one shape: a member some leave out
    // is one they ignore, but none reads a member as another type.
    const merged = {}
    const where = {}
    for (const r of reads) {
      for (const [m, h] of Object.entries(r.members)) {
        if (m in merged && merged[m] !== h) {
          problems.push(`${op}'s request reads ${m || 'its shape'} differently at ${where[m]} and ${r.at}: a public op has one shape`)
        }
        merged[m] ??= h
        where[m] ??= r.at
      }
    }
    prints[op] = Object.fromEntries(Object.entries(merged).sort())
  }
  const unmarked = new Map()
  for (const r of reached) {
    if (!marked.has(r.op)) {
      unmarked.set(r.op, [...(unmarked.get(r.op) ?? []), `${r.by} ${r.how} it`])
    }
  }
  for (const [op, by] of [...unmarked].sort()) {
    problems.push(`${op} is reached by others (${[...new Set(by)].join(', ')}), but ${feat(op)} does not mark it public in its slice's \`public\``)
  }
  return { prints: Object.fromEntries(Object.entries(prints).sort()), problems }
}

// What changed between the recorded fingerprints and today's: what went
// or changed, which a contract never does in place, and what was added.
export function compare(recorded, now) {
  const broken = []
  const added = []
  for (const [op, was] of Object.entries(recorded)) {
    if (!(op in now)) {
      broken.push(`${op} is no longer public: a public contract only expands`)
      continue
    }
    for (const [m, h] of Object.entries(was)) {
      if (!(m in now[op])) {
        broken.push(`${op}'s request lost ${m || 'its shape'}: a public contract only expands`)
      } else if (now[op][m] !== h) {
        broken.push(`${op}'s request changed ${m || 'its shape'}: a public contract only expands`)
      }
    }
  }
  for (const [op, is] of Object.entries(now)) {
    if (!recorded[op]) {
      added.push(op)
    }
    for (const m of Object.keys(is)) {
      if (!recorded[op] || !(m in recorded[op])) {
        added.push(recorded[op] ? `${op} ${m}` : op)
      }
    }
  }
  return { broken, added: [...new Set(added)] }
}

async function main(argv) {
  const check = argv.includes('--check')
  const repo = argv.filter((a) => !a.startsWith('--'))[0] ?? join(fileURLToPath(import.meta.url), '../..')
  const file = join(repo, FILE)
  const recorded = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const { prints, problems } = await fingerprint(repo, { noSql: argv.includes('--no-sql') })
  const { broken, added } = compare(recorded, prints)
  const refused = [...problems, ...broken]
  if (refused.length) {
    console.error(refused.join('\n'))
    console.error(`public: ${refused.length} refused`)
    process.exit(1)
  }
  if (check) {
    if (added.length) {
      console.error(`${added.join(', ')}: public and not yet fingerprinted; \`cella public\` records the expansion`)
      process.exit(1)
    }
    console.log(`public: ${Object.keys(prints).length} ops fingerprinted, none changed`)
    return
  }
  writeFileSync(file, `${JSON.stringify(prints, null, 2)}\n`)
  console.log(`public: ${Object.keys(prints).length} ops fingerprinted, ${added.length} expanded`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main(process.argv.slice(2))
}
