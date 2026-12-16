// guards: every guard comes from a rule, but those listed sqlOnly
// (architecture.md, "Rules, enforced twice"). A slice whose SQL registers
// a guard in `cella.guard` holds a conformance test,
// `_tests/conformance.test.ts`, which core db's suite drives: it refuses
// a guard the slice registers and its pg driver does not list, and holds
// each listed guard's WHENs equal to its rules compiled. A slice whose
// guards are not yet rules is in `pending` below, which only shrinks: one
// that holds a conformance test is refused there. A ruled slice's test
// holds its guards' words to its rules' too, by core db's `unsaid`, so a
// refusal reads the same in the preview and from the notary, but a slice
// in `unsaid` below, which only shrinks: one whose test calls `unsaid`
// is refused there. A slice whose collection names its records' readers,
// whom a mention may name, holds them in its conformance test equal to
// those row-level security lets read, by core db's `unread`. Read by
// `feat-check`, which counts the gaps; `node tools/guards.mjs` lists
// them, each rule and guard marked sqlOnly or tsOnly with why, and the
// slices pending and unsaid.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { besideSql, PG, sqlOf } from './slices.mjs'

// The slices whose guards are still hand-written SQL alone, by name, as
// `cella test slice` names them. Each leaves as its guards become rules.
export const pending = new Set([
])

// The ruled slices whose guards still say words of their own, not their
// rules' reasons and fixes, by name. Each leaves as its guards' THENs
// become its rules' words, its conformance test calling `unsaid`.
export const unsaid = new Set([
  'account',
  'account-membership',
  'account-membership-payslip-transaction',
  'account-membership-returns-transaction',
  'account-membership-transaction',
  'account-motion',
  'account-returns',
  'account-transaction',
  'bill',
  'bill-transaction',
  'blob',
  'circle',
  'circle-person',
  'circle-policy',
  'contact',
  'contact-invoice',
  'contact-project',
  'document',
  'document-meeting',
  'document-membership',
  'document-motion',
  'employment',
  'employment-membership',
  'employment-payslip',
  'employment-timesheet',
  'expense-file',
  'expense-membership',
  'expense-project',
  'expense-transaction',
  'file',
  'import',
  'invoice',
  'invoice-project',
  'invoice-transaction',
  'membership-project',
  'membership-task',
  'membership-timesheet',
  'motion-proposal',
  'payslip',
  'payslip-returns',
  'payslip-timesheet',
  'payslip-transaction',
  'project',
  'project-task',
  'project-timesheet',
  'proposal',
  'report',
  'returns',
  'returns-timesheet',
  'returns-transaction',
  'task',
  'timesheet',
  'transaction',
])

// A slice by its SQL, its pg driver, `<slice>/server/drivers/pg`: its
// name, whether it registers a guard, itself or through motion's register
// of what a motion asks, whether its package, at its folder, holds a
// conformance test, whether that test holds its guards' words, calling
// `unsaid`, whether its collection names its records' readers, in its
// server api, and whether its test holds them, calling `unread`.
export function slice(repo, sqlDir) {
  const dir = besideSql(sqlDir)
  const files = readdirSync(join(repo, sqlDir)).filter((f) => f.endsWith('.sql')).sort()
  const text = files.map((f) => readFileSync(join(repo, sqlDir, f), 'utf8')).join('\n')
  const test = join(repo, dir, '_tests', 'conformance.test.ts')
  const conformance = existsSync(test)
  const tested = conformance ? readFileSync(test, 'utf8') : ''
  const api = join(repo, dir, 'server', 'api', 'index.ts')
  const readers = existsSync(api) && /^\s*readers\s*[,:}]/m.test(readFileSync(api, 'utf8'))
  return {
    name: basename(dir),
    dir,
    guarded: /INSERT INTO cella\.guard\b|\bregister_ask_guard\(/.test(text),
    conformance,
    said: /\bunsaid\(/.test(tested),
    readers,
    read: /\bunread\(/.test(tested),
  }
}

// Every slice's SQL directory under `root`, as the repository holds it.
export function sqlDirs(repo, root = 'apps/org') {
  const out = []
  const find = (d) => {
    for (const e of readdirSync(join(repo, d), { withFileTypes: true })) {
      if (!e.isDirectory() || ['node_modules', '_tests', 'src', 'ts', 'rs', 'build', '_e2e'].includes(e.name)) {
        continue
      }
      const at = join(d, e.name)
      if (e.name === 'sql') {
        out.push(at)
      } else if (e.name === 'server' && sqlOf(d, repo)) {
        out.push(join(d, PG))
      } else {
        find(at)
      }
    }
  }
  if (existsSync(join(repo, root))) {
    find(root)
  }
  return out.sort()
}

// What is wrong with the slices' guards: one that registers a guard and
// holds no conformance test but is pending, and one pending that holds
// one; a ruled one whose test holds not its guards' words but is unsaid,
// and one unsaid whose test holds them; one whose collection names its
// records' readers and whose test holds them not equal to row-level
// security's; and what is listed, for feat-check's line.
export function unruled(repo, dirs = sqlDirs(repo), held = pending, quiet = unsaid) {
  const errors = []
  const all = dirs.map((d) => slice(repo, d))
  for (const s of all.filter((s) => s.readers && !s.read)) {
    errors.push(`${s.dir}: ${s.name}'s collection names its records' readers, and its _tests/conformance.test.ts holds them not; call unread, so the preview names as readers those row-level security lets read (architecture.md, "Conformance")`)
  }
  const slices = all.filter((s) => s.guarded || s.conformance)
  for (const s of slices) {
    if (s.guarded && !s.conformance && !held.has(s.name)) {
      errors.push(`${s.dir}: ${s.name} registers a guard and holds no _tests/conformance.test.ts; every guard comes from a rule, but those its pg driver lists sqlOnly (architecture.md, "Rules, enforced twice")`)
    }
    if (s.conformance && held.has(s.name)) {
      errors.push(`tools/guards.mjs: ${s.name} holds a conformance test and is still pending; take it out of pending`)
    }
    if (s.conformance && !s.said && !quiet.has(s.name)) {
      errors.push(`${s.dir}/_tests/conformance.test.ts: ${s.name}'s test holds not its guards' words to its rules'; call unsaid, so a refusal reads the same in the preview and from the notary (architecture.md, "Conformance")`)
    }
    if (s.said && quiet.has(s.name)) {
      errors.push(`tools/guards.mjs: ${s.name}'s conformance test calls unsaid and is still listed unsaid; take it out of unsaid`)
    }
  }
  return { errors, ruled: slices.filter((s) => s.conformance), pending: slices.filter((s) => held.has(s.name)), unsaid: slices.filter((s) => quiet.has(s.name)) }
}

// The gaps a ruled slice's rules and driver mark, as written: each
// `sqlOnly: '…'` or `tsOnly: '…'`, and a body's three guards by
// `bodyGuards(…)`.
export function marked(repo, dir) {
  const out = []
  const walk = (d) => {
    for (const name of existsSync(d) ? readdirSync(d, { withFileTypes: true }) : []) {
      const path = join(d, name.name)
      if (name.isDirectory() && !['node_modules', '_tests'].includes(name.name)) {
        walk(path)
      } else if (name.name === 'rules.ts') {
        const text = readFileSync(path, 'utf8')
        for (const m of text.matchAll(/(sqlOnly|tsOnly): (['`"])((?:\\.|(?!\2).)*)\2/g)) {
          const fn = text.slice(Math.max(0, m.index - 200), m.index).match(/fn: '([^']+)'[^{}]*$/)
          out.push(`${m[1]}${fn ? ` guard ${fn[1]}` : ' rule'}: ${m[3].replace(/\\'/g, "'")}`)
        }
        for (const m of text.matchAll(/bodyGuards\('(\w+)'\)/g)) {
          out.push(`sqlOnly guard ${m[1]}.contributed: a body's, authority`, `sqlOnly guard ${m[1]}.based: a body's, concurrency`, `sqlOnly guard ${m[1]}.legible: a body's, authority`)
        }
      }
    }
  }
  walk(join(repo, dir))
  return out
}

// Lists every gap: each ruled slice's marks, and the slices pending.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
  const { errors, ruled, pending: left, unsaid: quiet } = unruled(repo)
  for (const s of ruled) {
    console.log(`${s.name}: from rules`)
    marked(repo, s.dir).forEach((g) => console.log(`  ${g}`))
  }
  console.log(`pending, its guards SQL's alone: ${left.map((s) => s.name).join(', ')}`)
  console.log(`unsaid, its guards' words their own: ${quiet.map((s) => s.name).join(', ')}`)
  errors.forEach((e) => console.error(e))
  process.exitCode = errors.length ? 1 : 0
}
