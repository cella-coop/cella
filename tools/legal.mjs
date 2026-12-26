// legal: a legal mandate is the law's, and the law changing is cella
// changing: a release appends a row naming the row it supersedes, never
// editing the old one, so a past day's law reads again as it stood
// (_corpus/doc/architecture/commands.md, "Every power from a mandate").
// Each row a form's pack enacts, each `policy.enact(form, key, grantee,
// power, scope, says, source, from, until, supersedes, limit, currency)`
// of the policy feat's pg driver, read from its parsed SQL, is
// fingerprinted field by field into `apps/org/legal.json`, keyed by its
// id, `form:key`, which is committed and keeps every row ever recorded.
// With --check it refuses a call whose arguments are not literals, which
// the check cannot see, a row enacted twice, a row recorded and no longer
// enacted, a row whose fields are not the ones recorded, and one not yet
// recorded; without, it records a new row beside the old, and refuses as
// --check does what changed or went. `feat-check` runs the check, and
// `cella public` records.
//
//   node tools/legal.mjs [--check] [<repo>]

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { entries, named } from './repo.mjs'
import { parse, strings, walk } from './sql.mjs'

export const FILE = 'apps/org/legal.json'

// `policy.enact`'s arguments, in the order it declares them.
export const FIELDS = ['form', 'key', 'grantee', 'power', 'scope', 'says', 'source', 'from', 'until', 'supersedes', 'limit', 'currency']

// Where each app's packs sit: the policy feat's pg driver.
const PACKS = 'core/feats/policy/server/drivers/pg'

// An argument as a literal: a string, a number, null, or a literal cast to
// a type, `'2027-01-01'::date`; undefined where it is anything else.
function literal(a) {
  if (a?.TypeCast) {
    return literal(a.TypeCast.arg)
  }
  const c = a?.A_Const
  if (!c) {
    return undefined
  }
  if (c.isnull) {
    return null
  }
  if (c.sval) {
    return c.sval.sval
  }
  if (c.ival) {
    return c.ival.ival ?? 0
  }
  return c.fval?.fval
}

// The rows one file's SQL enacts, each `{ row, at }`, and what the check
// cannot see: a call of `policy.enact` whose arguments are not all
// literals, positional or named.
export function enacted(text, at) {
  const rows = []
  const problems = []
  let stmts = []
  try {
    stmts = parse(text).stmts ?? []
  } catch {
    // A file that does not parse, which the SQL check refuses.
  }
  walk(stmts, (key, n) => {
    if (key !== 'FuncCall' || strings(n.funcname).join('.') !== 'policy.enact') {
      return
    }
    const row = Object.fromEntries(FIELDS.map((f) => [f, null]))
    let seen = true
    ;(n.args ?? []).forEach((a, i) => {
      const name = a.NamedArgExpr ? a.NamedArgExpr.name : FIELDS[i]
      const value = literal(a.NamedArgExpr ? a.NamedArgExpr.arg : a)
      if (!FIELDS.includes(name) || value === undefined) {
        seen = false
      } else {
        row[name] = value === null ? null : String(value)
      }
    })
    if (!seen || !row.form || !row.key) {
      problems.push(`${at}: calls policy.enact with an argument that is no literal, which the check cannot see: enact each legal mandate by literals`)
      return
    }
    rows.push({ row, at })
  })
  return { rows, problems }
}

// Every row the tree's packs enact, by its id, and what is wrong with
// them: a call the check cannot see, and a row enacted twice.
export function read(repo) {
  const rows = {}
  const problems = []
  for (const app of entries(repo, 'apps')) {
    const dir = join('apps', app, PACKS)
    for (const f of named(repo, dir, '.sql')) {
      const at = join(dir, f)
      const found = enacted(readFileSync(join(repo, at), 'utf8'), at)
      problems.push(...found.problems)
      for (const { row, at: where } of found.rows) {
        const id = `${row.form}:${row.key}`
        if (rows[id]) {
          problems.push(`${where}: enacts ${id}, which ${rows[id].at} enacts already: a legal mandate is one row, superseded by a new one under its own key`)
          continue
        }
        rows[id] = { row, at: where }
      }
    }
  }
  return { rows, problems }
}

// What changed between the recorded rows and today's: a row that went or
// whose fields changed, each of which stands once written; and what is
// new, which is recorded.
export function compare(recorded, now) {
  const broken = []
  const added = []
  const stands = '(architecture/commands.md, "Every power from a mandate")'
  for (const [id, was] of Object.entries(recorded)) {
    const is = now[id]
    if (!is) {
      broken.push(`${id} is recorded and no longer enacted: a law repealed is a new row superseding it that grants nothing, never a row removed ${stands}`)
      continue
    }
    for (const f of FIELDS) {
      if ((was[f] ?? null) !== is.row[f]) {
        broken.push(`${is.at}: ${id} changed its ${f}: a change in the law is a new row superseding it from the day it applies, never an edit ${stands}`)
      }
    }
  }
  for (const id of Object.keys(now)) {
    if (!recorded[id]) {
      added.push(id)
    }
  }
  return { broken, added }
}

// The record with what is new added beside what it kept.
export function record(recorded, now) {
  const out = structuredClone(recorded)
  for (const [id, { row }] of Object.entries(now)) {
    out[id] ??= row
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
}

// Everything the check refuses, as feat-check reports it, and how many
// rows it read.
export function check(repo) {
  const file = join(repo, FILE)
  const recorded = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const { rows, problems } = read(repo)
  const { broken, added } = compare(recorded, rows)
  const errors = [...problems, ...broken]
  if (added.length) {
    errors.push(`${added.join(', ')}: a legal mandate not yet fingerprinted; \`cella public\` records it`)
  }
  return { errors, count: Object.keys(rows).length }
}

function main(argv) {
  const repo = argv.filter((a) => !a.startsWith('--'))[0] ?? join(fileURLToPath(import.meta.url), '../..')
  if (argv.includes('--check')) {
    const { errors, count } = check(repo)
    if (errors.length) {
      console.error(errors.join('\n'))
      process.exit(1)
    }
    console.log(`legal: ${count} legal mandates fingerprinted, none changed`)
    return
  }
  const file = join(repo, FILE)
  const recorded = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const { rows, problems } = read(repo)
  const { broken, added } = compare(recorded, rows)
  const refused = [...problems, ...broken]
  if (refused.length) {
    console.error(refused.join('\n'))
    console.error(`legal: ${refused.length} refused`)
    process.exit(1)
  }
  writeFileSync(file, `${JSON.stringify(record(recorded, rows), null, 2)}\n`)
  console.log(`legal: ${Object.keys(rows).length} legal mandates fingerprinted, ${added.length} recorded`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2))
}
