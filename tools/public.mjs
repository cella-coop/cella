// cella check public: the public contracts, which only expand
// (_corpus/doc/architecture.md, "V. Evolution"). A domain event or command
// other slices reach is marked public by its feat, in its slice's
// `public`: one another slice guards on (a `cella.guard` row it owns),
// runs as a write of its own (`action(op, …)`) or reacts to (`on`). Each
// public op's request, the TypeScript type its feat's `action` reads as
// the compiler sees it, is fingerprinted member by member into
// `apps/org/public.json`, which is committed. With --check it refuses an
// op others reach that its feat does not mark public, a public op or a
// member of its request that is gone or whose type changed, and one not
// yet recorded; without, it records what expanded, a new op or a new
// member, and refuses as --check does what changed or went. A contract
// that must change contracts by hand, in a commit of its own.
//
//   node tools/public.mjs [--check] [<repo>]

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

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

// The rows a VALUES list holds, each its values in order, a quoted
// literal's text, a cast after it dropped: `('a', 'b'::regprocedure)`.
function rows(values) {
  const out = []
  let row = null
  let depth = 0
  for (let i = 0; i < values.length; i++) {
    const c = values[i]
    if (c === "'") {
      let j = i + 1
      let text = ''
      while (j < values.length && !(values[j] === "'" && values[j + 1] !== "'")) {
        text += values[j] === "'" ? (j++, "'") : values[j]
        j++
      }
      row?.push(text)
      i = j
    } else if (c === '(') {
      depth++
      if (depth === 1) {
        row = []
      }
    } else if (c === ')') {
      depth--
      if (depth === 0 && row) {
        out.push(row)
        row = null
      }
    }
  }
  return out
}

// A call's arguments: the text from `at`, just past its `(`, to the
// `)` that closes it, a quoted literal's parentheses skipped.
function within(text, at) {
  let depth = 1
  for (let i = at; i < text.length; i++) {
    if (text[i] === "'") {
      i = text.indexOf("'", i + 1)
      while (i >= 0 && text[i + 1] === "'") {
        i = text.indexOf("'", i + 2)
      }
      if (i < 0) {
        break
      }
    } else if (text[i] === '(') {
      depth++
    } else if (text[i] === ')' && --depth === 0) {
      return text.slice(at, i)
    }
  }
  return text.slice(at)
}

// The ops other slices guard on: each `cella.guard` row whose owner is
// not the op's feat, its columns in any order and its keywords in any case.
export function guarded(repo) {
  const out = []
  const files = walk(join(repo, 'apps/org'), (p) => p.endsWith('.sql'))
  // The slice defining each SQL function, `schema.name`, a helper's owner;
  // none for core's, whose guards over every op read no op's request.
  const defines = new Map()
  for (const file of files) {
    const path = relative(repo, file)
    for (const m of readFileSync(file, 'utf8').matchAll(/create\s+(?:or\s+replace\s+)?function\s+(\w+\.\w+)\s*\(/gi)) {
      defines.set(m[1].toLowerCase(), /apps\/org\/core\//.test(path.split(sep).join('/')) ? null : owner(path))
    }
  }
  // The tables a helper fills with an op its caller names, `(op, …)
  // VALUES (register_cite.action, …)`: a guard attached over one of them
  // reaches only the ops those calls name.
  const fed = new Set()
  for (const file of files) {
    for (const m of readFileSync(file, 'utf8').matchAll(/insert\s+into\s+(\w+\.\w+)\s*\(([^)]*)\)\s*values\s*\(([^;]*?)\)\s*;/gi)) {
      const cols = m[2].split(',').map((c) => c.trim().toLowerCase())
      const value = m[3].split(',')[cols.indexOf('op')]?.trim()
      if (value && /^\w+\.\w+$/.test(value)) {
        fed.add(m[1].toLowerCase())
      }
    }
  }
  for (const file of files) {
    const text = readFileSync(file, 'utf8').replace(/--.*$/gm, '')
    // A registration it cannot read, `INSERT … SELECT` or a value not a
    // literal, is a helper's, inside a function's body, whose callers name
    // the op (below), or core's: core's authority guards every op with a
    // power, reading no op's request. Elsewhere it is refused, so every
    // guard on another slice's op names that op.
    for (const m of text.matchAll(/insert\s+into\s+"?cella"?\s*\.\s*"?guard"?(?=[\s(])([^;]*);/gi)) {
      const read = /^\s*\(([^)]*)\)\s*values([^;]*)$/i.exec(m[1])
      const literal = read && rows(read[2]).every((r) => r.length === read[1].split(',').length)
      // Inside a function's body: a `$$` one still open, or a `BEGIN ATOMIC`
      // one whose `END;` has not come.
      const before = text.slice(0, m.index)
      const opened = [...before.matchAll(/create\s+(?:or\s+replace\s+)?function\b/gi)].pop()
      const atomic = opened && /begin\s+atomic/i.test(before.slice(opened.index)) && !/\bend\s*;/i.test(before.slice(opened.index))
      const inside = (before.match(/\$\$/g) ?? []).length % 2 === 1 || atomic
      // A helper's guard is read where its op is the helper's own
      // parameter, which its callers name (below), a literal, or an op of
      // tables helpers fill so; any other is refused, as outside a helper.
      const fn = opened && /function\s+\w+\.(\w+)/i.exec(before.slice(opened.index))?.[1]
      const select = /^\s*\(([^)]*)\)\s*select\s+([\s\S]*?)\s+from\s+([\s\S]*)$/i.exec(m[1]) ?? /^\s*\(([^)]*)\)\s*select\s+([\s\S]*)$/i.exec(m[1])
      const cols = select ? select[1].split(',').map((c) => c.trim().replaceAll('"', '').toLowerCase()) : []
      const opExpr = select?.[2].split(',')[cols.indexOf('op')]?.trim() ?? ''
      const tables = [...(select?.[3] ? `from ${select[3]}` : '').matchAll(/\b(?:from|join)\s+(\w+\.\w+)/gi)].map((x) => x[1].toLowerCase())
      const ownParam = Boolean(fn) && new RegExp(`^${fn}\\.\\w+$`, 'i').test(opExpr)
      const overFed = /^(\w+\.)?op$/i.test(opExpr) && tables.length > 0 && tables.every((x) => fed.has(x))
      const helper = inside && (ownParam || overFed || /^'[^']*'$/.test(opExpr))
      // An op it names as a literal, as a helper's body may, is its file's
      // slice's to guard on.
      const by = /apps\/org\/core\//.test(file.split(sep).join('/')) ? null : owner(relative(repo, file))
      for (const [, op] of literal ? [] : m[1].matchAll(/'([a-z-]+:[a-z-]+:[a-z-]+)'/g)) {
        if (by && feat(op) !== by) {
          out.push({ op, by, how: 'guards on' })
        }
      }
      if (!literal && !helper && by) {
        out.push({ unread: `${relative(repo, file)} registers a guard by ${m[1].trim().split(/\s+/).slice(0, 6).join(' ')} …, which the check cannot read; a guard outside core names its op, its function and its owner as literals in VALUES` })
      }
    }
    for (const m of text.matchAll(/insert\s+into\s+"?cella"?\s*\.\s*"?guard"?(?=[\s(])\s*\(([^)]*)\)\s*values([^;]*);/gi)) {
      const cols = m[1].split(',').map((c) => c.trim().replaceAll('"', '').toLowerCase())
      for (const row of rows(m[2])) {
        const op = row[cols.indexOf('op')]
        const by = row[cols.indexOf('owner')]
        if (op && by && feat(op) !== by) {
          out.push({ op, by, how: 'guards on' })
        }
      }
    }
    // A call of a slice's SQL function naming an op, in any argument, as
    // `motion.register_cite('op', …)` does: what it attaches is that
    // slice's, and the slice whose file calls it depends on it too.
    const caller = owner(relative(repo, file))
    for (const m of text.matchAll(/\b(\w+\.\w+)\s*\(/g)) {
      const helper = defines.get(m[1].toLowerCase())
      if (helper === undefined || helper === null) {
        continue
      }
      for (const [, op] of within(text, m.index + m[0].length).matchAll(/'([a-z-]+:[a-z-]+:[a-z-]+)'/g)) {
        for (const by of new Set([caller, helper])) {
          if (by && feat(op) !== by) {
            out.push({ op, by, how: 'guards on' })
          }
        }
      }
    }
  }
  return out
}

// The TypeScript compiler, from the tools' own dependencies.
function compiler() {
  return createRequire(import.meta.url)('typescript')
}

// A type written out whole, as the compiler sees it: a named interface's
// members spelled out, so a change to one changes what it reads.
function spell(ts, checker, type, at, seen = []) {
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
function members(ts, checker, type, at, seen = []) {
  const props = checker.getPropertiesOfType(type).map((p) => [
    p.getName() + (p.getFlags() & ts.SymbolFlags.Optional ? '?' : ''),
    spell(ts, checker, checker.getTypeOfSymbolAtLocation(p, at), at, seen),
  ])
  const index = checker.getIndexInfosOfType(type).map((i) => [`[${checker.typeToString(i.keyType)}]`, spell(ts, checker, i.type, at, seen)])
  return [...props, ...index].sort((a, b) => (a[0] < b[0] ? -1 : 1))
}

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16)

// What the slices' TypeScript says: each slice's `public` ops, the ops
// other slices run or react to, and each `action`'s request by op, read
// in its feat's own slices.
export function read(repo) {
  const ts = compiler()
  const files = walk(join(repo, 'apps/org'), (p) => /\/ts\/src\/api\/.*\.ts$/.test(p.split(sep).join('/')))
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
  const built = (fn) => {
    const out = new Set()
    const walkBody = (n) => {
      const w = written(n)
      if (w) {
        out.add(w.op)
      }
      ts.forEachChild(n, walkBody)
    }
    if (fn.body) {
      walkBody(fn.body)
    }
    return out
  }
  // A write an object literal builds: its op, and the request it signs.
  const written = (node) => {
    if (!ts.isObjectLiteralExpression(node)) {
      return null
    }
    const prop = (name) => node.properties.find((p) => p.name && ts.isIdentifier(p.name) && p.name.text === name)
    const op = prop('op')
    const req = prop('request')
    const value = (p) => (ts.isShorthandPropertyAssignment(p) ? p.name : ts.isPropertyAssignment(p) ? p.initializer : null)
    const t = op && value(op) && checker.getTypeAtLocation(value(op))
    return req && value(req) && t?.isStringLiteral() && OP.test(t.value) ? { op: t.value, request: value(req) } : null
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
  // An op's request as one place reads it, member by member.
  const request = (op, type, node, path, sf) => {
    const flat = type.getFlags() & ts.TypeFlags.Object && !checker.isArrayType(type) ? members(ts, checker, type, node) : [['', spell(ts, checker, type, node)]]
    const at = `${path}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`
    requests.set(op, [...(requests.get(op) ?? []), { at, members: Object.fromEntries(flat.map(([k, v]) => [k.replace(/\?$/, ''), hash(`${k} ${v}`)])) }])
  }
  for (const sf of program.getSourceFiles()) {
    const path = relative(repo, sf.fileName)
    const slice = owner(path)
    if (!slice || path.includes('node_modules') || !/\/ts\/src\//.test(path)) {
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
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'action' && node.arguments.length >= 3) {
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
            request(op, checker.getTypeOfSymbolAtLocation(param, node), node, path, sf)
          }
        }
      }
      // A handler, `(input: I, deps): Out<op, …>`, reads the request of each
      // op its outcome's type names, wherever it is written: some feats'
      // ops are run by a graft's handler.
      // A write, `{ op, request }`, the request it signs.
      const w = written(node)
      if (w) {
        request(w.op, checker.getTypeAtLocation(w.request), node, path, sf)
      }
      if (ts.isFunctionLike(node) && node.type && node.parameters.length && !ts.isFunctionTypeNode(node)) {
        for (const op of ops(node.type)) {
          request(op, checker.getTypeAtLocation(node.parameters[0]), node, path, sf)
          if (feat(op) !== slice) {
            reached.push({ op, by: slice, how: 'runs' })
          }
        }
      }
      // A call of another slice's handler, a published write run directly.
      if (ts.isCallExpression(node)) {
        let s = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression)
        if (s && s.getFlags() & ts.SymbolFlags.Alias) {
          s = checker.getAliasedSymbol(s)
        }
        for (const d of s?.getDeclarations() ?? []) {
          const fn = ts.isVariableDeclaration(d) && d.initializer && ts.isFunctionLike(d.initializer) ? d.initializer : d
          if (ts.isFunctionLike(fn) && owner(relative(repo, d.getSourceFile().fileName)) !== slice) {
            for (const op of [...(fn.type ? ops(fn.type) : []), ...built(fn)]) {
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
  return { marked, reached: [...reached, ...guarded(repo)], requests }
}

// The fingerprints of what the slices declare public, and what is wrong
// with them: an op others reach and its feat leaves unmarked, a mark
// outside the op's own feat, one with no action of its feat to read, and
// a request its feat's actions read differently.
export function fingerprint(repo) {
  const { marked, reached: all, requests } = read(repo)
  const problems = all.filter((r) => r.unread).map((r) => r.unread)
  const reached = all.filter((r) => !r.unread)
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

function main(argv) {
  const check = argv.includes('--check')
  const repo = argv.filter((a) => !a.startsWith('--'))[0] ?? join(fileURLToPath(import.meta.url), '../..')
  const file = join(repo, FILE)
  const recorded = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const { prints, problems } = fingerprint(repo)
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
  main(process.argv.slice(2))
}
