// guards: every guard comes from a rule, but those listed sqlOnly
// (architecture.md, "Rules, enforced twice"). A slice whose SQL registers
// a guard in `cella.guard` holds a conformance test,
// `_tests/conformance.test.ts`, which core db's suite drives: it refuses
// a guard the slice registers and its pg driver does not list, and holds
// each listed guard's WHENs equal to its rules compiled. A slice whose
// guards are not yet rules is in `pending` below, which only shrinks: one
// that holds a conformance test is refused there. Read by `feat-check`,
// which counts the gaps; `node tools/guards.mjs` lists them, each rule
// and guard marked sqlOnly or tsOnly with why, and the slices pending.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// The slices whose guards are still hand-written SQL alone, by name, as
// `cella test slice` names them. Each leaves as its guards become rules.
export const pending = new Set([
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
  'circle',
  'circle-person',
  'contact',
  'document',
  'document-meeting',
  'document-membership',
  'document-motion',
  'employment',
  'employment-file',
  'employment-membership',
  'employment-payslip',
  'employment-timesheet',
  'expense-file',
  'expense-membership',
  'expense-project',
  'expense-transaction',
  'file',
  'file-membership',
  'import',
  'invoice',
  'invoice-transaction',
  'meeting',
  'meeting-membership',
  'membership',
  'membership-motion',
  'membership-project',
  'membership-task',
  'membership-timesheet',
  'motion',
  'motion-proposal',
  'motion-returns',
  'payslip',
  'payslip-returns',
  'payslip-timesheet',
  'payslip-transaction',
  'person',
  'project',
  'proposal',
  'report',
  'returns',
  'returns-timesheet',
  'returns-transaction',
  'task',
  'timesheet',
  'transaction',
])

// A slice by its SQL, `<slice>/core/sql` for a feat, `<slice>/sql` for a
// graft or a core feat: its name, whether it registers a guard, itself or
// through motion's register of what a motion asks, and whether its
// package beside its SQL, `ts/`, holds a conformance test.
export function slice(repo, sqlDir) {
  const home = sqlDir.endsWith('/core/sql') ? dirname(dirname(sqlDir)) : dirname(sqlDir)
  const dir = join(dirname(sqlDir), 'ts')
  const files = readdirSync(join(repo, sqlDir)).filter((f) => f.endsWith('.sql')).sort()
  const text = files.map((f) => readFileSync(join(repo, sqlDir, f), 'utf8')).join('\n')
  return { name: basename(home), dir, guarded: /INSERT INTO cella\.guard\b|\bregister_ask_guard\(/.test(text), conformance: existsSync(join(repo, dir, '_tests', 'conformance.test.ts')) }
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
// one; and what is listed, for feat-check's line.
export function unruled(repo, dirs = sqlDirs(repo)) {
  const errors = []
  const slices = dirs.map((d) => slice(repo, d)).filter((s) => s.guarded || s.conformance)
  for (const s of slices) {
    if (s.guarded && !s.conformance && !pending.has(s.name)) {
      errors.push(`${s.dir}: ${s.name} registers a guard and holds no _tests/conformance.test.ts; every guard comes from a rule, but those its pg driver lists sqlOnly (architecture.md, "Rules, enforced twice")`)
    }
    if (s.conformance && pending.has(s.name)) {
      errors.push(`tools/guards.mjs: ${s.name} holds a conformance test and is still pending; take it out of pending`)
    }
  }
  return { errors, ruled: slices.filter((s) => s.conformance), pending: slices.filter((s) => pending.has(s.name)) }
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
  const { errors, ruled, pending: left } = unruled(repo)
  for (const s of ruled) {
    console.log(`${s.name}: from rules`)
    marked(repo, s.dir).forEach((g) => console.log(`  ${g}`))
  }
  console.log(`pending, its guards SQL's alone: ${left.map((s) => s.name).join(', ')}`)
  errors.forEach((e) => console.error(e))
  process.exitCode = errors.length ? 1 : 0
}
