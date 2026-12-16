// seed: founds a mock coop from its fixture's directory, as the log's
// first entry, the founding (the import feat's `membership-motion:scope:found`), which
// carries the state the mock coop held before its log with it
// (`seed/found.mjs`).
// It connects to DATABASE_URL if set, otherwise by the PG* variables.
// Usage: node tools/seed.mjs apps/org/fixtures/<coop> [--scenario NAME]

import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parse } from 'smol-toml'
import pg from 'pg'
import { seed } from './seed/found.mjs'
import { parts } from './seed/url.mjs'

const dir = process.argv[2]
// The scenarios a seed may play, which the flake's package keeps of _e2e.
const stories = JSON.parse(readFileSync(new URL('./seed/stories.json', import.meta.url), 'utf8'))
const scenarios = []
for (let i = 3; i < process.argv.length; i += 2) {
  if (process.argv[i] !== '--scenario' || !stories.includes(process.argv[i + 1])) {
    throw new Error(`unknown scenario; available stories: ${stories.join(', ')}`)
  }
  scenarios.push(process.argv[i + 1])
}
if (scenarios.length > 1) {
  throw new Error('seed one story at a time; run cella db reset before seeding another')
}
// A story connects by the PG* variables, as the e2e scenarios do, and as
// the app's role as well as the superuser: a URL becomes them, its host
// a socket's directory where its `host` parameter names one.
if (scenarios.length && process.env.DATABASE_URL) {
  const at = parts(process.env.DATABASE_URL)
  const set = (name, value) => {
    if (value) process.env[name] = String(value)
  }
  set('PGHOST', at.host)
  set('PGPORT', at.port)
  set('PGUSER', at.user)
  set('PGPASSWORD', at.password)
  set('PGDATABASE', at.database)
}
const read = (file) => {
  const path = join(dir, `${file}.toml`)
  return existsSync(path) ? parse(readFileSync(path, 'utf8')) : {}
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()
try {
  if (scenarios.length && (await db.query('SELECT EXISTS (SELECT FROM cella.log) AS seeded')).rows[0].seeded) {
    throw new Error('database already seeded; run cella db reset first')
  }
  const { outcome, said } = await seed(db, read, { from: basename(dir), dir })
  if (outcome.state !== 'settled') {
    throw new Error(`${basename(dir)} was not founded: ${outcome.state === 'refused' ? outcome.reason : outcome.state}`)
  }
  console.log(`seed: ${said} into ${db.database}, founded as log entry ${outcome.entry}`)
  // The founding fills every table at once, and leaves the planner no
  // statistics of them until autovacuum's own analyze gets there, which
  // on a loaded host races the reads that follow, and a template cloned
  // first keeps none: a plan sized to empty tables explodes against
  // Lanterne's, as a link table's policy reading its every end does under
  // a join (`_e2e/reads.test.ts` says the same of its own load). The seed
  // analyzes once the tables it filled, as a live scope's autovacuum
  // would. The notary's own it leaves: its log holds the founding alone,
  // and read at one entry the planner scans it for each record whose
  // makers `cella.made` reads, rather than its index, the founding's
  // whole state each time; the log grows from here.
  const { rows: filled } = await db.query(
    `SELECT format('%I.%I', schemaname, tablename) AS t FROM pg_tables WHERE schemaname NOT IN ('cella', 'pg_catalog', 'information_schema')`,
  )
  await db.query(`ANALYZE ${filled.map((r) => r.t).join(', ')}`)
} finally {
  await db.end()
}
// Each story opens its own app connection and advances the dev clock as its
// test does. Import only after founding, and leave the resulting rows in place.
if (scenarios.length) {
  process.env.CELLA_STORY = '1'
  for (const name of scenarios) {
    const { story } = await import(`../apps/org/core/shells/web/_e2e/${name}.test.ts`)
    await story()
    console.log(`seed: ${name} story played`)
  }
}
