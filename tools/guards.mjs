// guards: every guard comes from a rule, but those listed sqlOnly
// (architecture/record-changes.md, "Rules, enforced twice"). A slice whose SQL registers
// a guard in `cella.guard` holds a conformance test,
// `_tests/conformance.test.ts`, which core db's suite drives: it refuses
// a guard the slice registers and its pg driver does not list, and holds
// each listed guard's WHENs equal to its rules compiled. A ruled slice's
// test holds its guards' words to its rules' too, by core db's `unsaid`,
// so a refusal reads the same in the preview and from the notary. A
// slice whose collection names its records' readers, whom a mention may
// name, holds them in its conformance test equal to those row-level
// security lets read, by core db's `unread`. Read by
// `feat-check`, which counts the gaps; `node tools/guards.mjs` lists
// them, each rule and guard marked sqlOnly or tsOnly with why.

import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { besideSql, PG, sqlOf } from './slices.mjs'
import { folders, named, under } from './repo.mjs'
import { strings, trees, walk } from './sql.mjs'

// A slice by its SQL, its pg driver, `<slice>/server/drivers/pg`: its
// name, whether it registers a guard, itself or through motion's register
// of what a motion asks, whether its package, at its folder, holds a
// conformance test, whether that test holds its guards' words, calling
// `unsaid`, whether its collection names its records' readers, in its
// server api, and whether its test holds them, calling `unread`.
export function slice(repo, sqlDir) {
  const dir = besideSql(sqlDir)
  const files = named(repo, sqlDir, '.sql')
  const test = join(repo, dir, '_tests', 'conformance.test.ts')
  const conformance = existsSync(test)
  const tested = conformance ? readFileSync(test, 'utf8') : ''
  const api = join(repo, dir, 'server', 'api', 'index.ts')
  const readers = existsSync(api) && /^\s*readers\s*[,:}]/m.test(readFileSync(api, 'utf8'))
  return {
    name: basename(dir),
    dir,
    guarded: files.some((f) => registers(readFileSync(join(repo, sqlDir, f), 'utf8'))),
    conformance,
    said: /\bunsaid\(/.test(tested),
    readers,
    read: /\bunread\(/.test(tested),
  }
}

// Whether a file's SQL registers a guard, as its parsed tree says: a row
// it inserts into cella.guard, or a call of motion's register of what a
// motion asks, `register_ask_guard`, in a statement or a body.
function registers(text) {
  let yes = false
  for (const t of trees(text)) {
    walk(t, (key, n) => {
      if (key === 'InsertStmt' && n.relation?.schemaname === 'cella' && n.relation.relname === 'guard') {
        yes = true
      }
      if (key === 'FuncCall' && strings(n.funcname).at(-1) === 'register_ask_guard') {
        yes = true
      }
    })
  }
  return yes
}

// Every slice's SQL directory under `root`, as the repository holds it.
export function sqlDirs(repo, root = 'apps/org') {
  const out = []
  const find = (d) => {
    for (const name of folders(repo, d)) {
      if (['node_modules', '_tests', 'src', 'ts', 'rs', 'build', '_e2e'].includes(name)) {
        continue
      }
      const at = join(d, name)
      if (name === 'sql') {
        out.push(at)
      } else if (name === 'server' && sqlOf(d, repo)) {
        out.push(join(d, PG))
      } else {
        find(at)
      }
    }
  }
  find(root)
  return out.sort()
}

// What is wrong with the slices' guards: one that registers a guard and
// holds no conformance test; a ruled one whose test holds not its guards'
// words; one whose collection names its records' readers and whose test
// holds them not equal to row-level security's; and the ruled slices, for
// feat-check's line.
export function unruled(repo, dirs = sqlDirs(repo)) {
  const errors = []
  const all = dirs.map((d) => slice(repo, d))
  for (const s of all.filter((s) => s.readers && !s.read)) {
    errors.push(`${s.dir}: ${s.name}'s collection names its records' readers, and its _tests/conformance.test.ts holds them not; call unread, so the preview names as readers those row-level security lets read (architecture/record-changes.md, "Conformance")`)
  }
  const slices = all.filter((s) => s.guarded || s.conformance)
  for (const s of slices) {
    if (s.guarded && !s.conformance) {
      errors.push(`${s.dir}: ${s.name} registers a guard and holds no _tests/conformance.test.ts; every guard comes from a rule, but those its pg driver lists sqlOnly (architecture/record-changes.md, "Rules, enforced twice")`)
    }
    if (s.conformance && !s.said) {
      errors.push(`${s.dir}/_tests/conformance.test.ts: ${s.name}'s test holds not its guards' words to its rules'; call unsaid, so a refusal reads the same in the preview and from the notary (architecture/record-changes.md, "Conformance")`)
    }
  }
  return { errors, ruled: slices.filter((s) => s.conformance) }
}

// The gaps a ruled slice's rules and driver mark, as written: each
// `sqlOnly: '…'` or `tsOnly: '…'`, and a body's three guards by
// `bodyGuards(…)`.
export function marked(repo, dir) {
  const out = []
  for (const path of under(repo, dir, ['_tests']).filter((f) => basename(f) === 'rules.ts')) {
    const text = readFileSync(join(repo, path), 'utf8')
    for (const m of text.matchAll(/(sqlOnly|tsOnly): (['`"])((?:\\.|(?!\2).)*)\2/g)) {
      const fn = text.slice(Math.max(0, m.index - 200), m.index).match(/fn: '([^']+)'[^{}]*$/)
      out.push(`${m[1]}${fn ? ` guard ${fn[1]}` : ' rule'}: ${m[3].replace(/\\'/g, "'")}`)
    }
    for (const m of text.matchAll(/bodyGuards\('(\w+)'\)/g)) {
      out.push(`sqlOnly guard ${m[1]}.contributed: a body's, authority`, `sqlOnly guard ${m[1]}.based: a body's, concurrency`, `sqlOnly guard ${m[1]}.legible: a body's, authority`)
    }
  }
  return out
}

// Lists every gap: each ruled slice's marks.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
  const { errors, ruled } = unruled(repo)
  for (const s of ruled) {
    console.log(`${s.name}: from rules`)
    marked(repo, s.dir).forEach((g) => console.log(`  ${g}`))
  }
  errors.forEach((e) => console.error(e))
  process.exitCode = errors.length ? 1 : 0
}
