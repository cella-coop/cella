// A slice's calls as user commands, end to end on a seeded Lanterne
// through the built shell (architecture/shells.md, "User commands"): Thomas's
// terminal holds his key in a TEST-ONLY keystore of its own
// (`CELLA_TEST_KEYSTORE`), his fixture device's, as `cella device enrol`
// would have left a key the keyring holds, and knows his scope by `cella
// scope add`. `cella expense` lists the calls his powers reach and
// hides each command whose power he holds none of, which `--all` lists
// marked with it. A dry run of a submit of two expenses, one of them
// Yusuf's, prints what would apply and Yusuf's refusal with its reason,
// signs nothing and logs nothing; the real call then applies his own and
// prints the same refusal, exiting 1, the log holding one entry more; a
// call of one prints its op and entry and exits 0. A query prints the JSON
// it answers, an unknown call is a usage error, exit 2, and the
// description is kept in the terminal's cache by its fingerprint. A
// command's help lists its flags, the fields its form declares, and a
// flag it does not declare exits 2 before anything is signed; core's
// commands list theirs as expense's do, and motion's its kind's arguments
// as a family, a flag for each of their names. Run by
// `cella test e2e commands`.
// covers: expense task membership core motion

import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { fixture } from '@cella/org-sign'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)

const thomas = 'thomas@lanterne.example'
const dir = mkdtempSync(join(tmpdir(), 'cella-commands-'))
const env = { XDG_CONFIG_HOME: join(dir, 'config'), XDG_CACHE_HOME: join(dir, 'cache'), CELLA_TEST_KEYSTORE: join(dir, 'keystore') }

// A run of this cella as Thomas's terminal: what it printed, and its exit.
function cella(...args: string[]) {
  const child = spawn(process.env.CELLA_BIN!, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  let err = ''
  child.stdout.on('data', (d: Buffer) => (out += d.toString()))
  child.stderr.on('data', (d: Buffer) => (err += d.toString()))
  return new Promise<{ code: number | null; out: string; err: string }>((resolve, reject) => {
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, out, err }))
  })
}

const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const entries = async () => (await one<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).n
const status = async (ids: string[]) =>
  Object.fromEntries((await su.query<{ id: string; status: string }>('SELECT id, status FROM expense.expense WHERE id = ANY($1)', [ids])).rows.map((r) => [r.id, r.status]))

before(async () => {
  await su.connect()
  await shell.start('2026-10-24')
  // His fixture device's TEST-ONLY seed, derived as `@cella/org-sign`'s
  // `fixture` derives it, held where the keystore would hold his key.
  const { rows } = await su.query<{ key: string; label: string }>(
    `SELECT encode(key, 'hex') AS key, label FROM person.device WHERE address = $1 AND revoked IS NULL ORDER BY enrolled`,
    [thomas],
  )
  let seed: string | undefined
  for (const r of rows) {
    if ((await fixture(thomas, r.label)).key === r.key) {
      seed = createHash('sha256').update(`cella fixture device key, test-only, never a member's\n${thomas}\n${r.label}`).digest('hex')
    }
  }
  assert.ok(seed, `${thomas} holds a fixture device in force`)
  mkdirSync(env.CELLA_TEST_KEYSTORE, { recursive: true })
  writeFileSync(join(env.CELLA_TEST_KEYSTORE, thomas), seed)
  const added = await cella('scope', 'add', thomas, shell.base)
  assert.equal(added.code, 0, added.err)
})

after(async () => {
  await shell.stop()
  await su.end()
  rmSync(dir, { recursive: true, force: true })
})

test('cella expense lists the calls his powers reach, hides each command beyond them, and --all lists those marked with the power each needs', async () => {
  const described = (await shell.json('/api/openapi.json', thomas)) as { paths: Record<string, { post?: { 'x-cella-power'?: string } }> }
  const held = new Set(((await shell.json('/api/membership/powers', thomas)) as { power: string }[]).map((p) => p.power))
  const commands = Object.entries(described.paths).flatMap(([path, ops]) => {
    const m = path.match(/^\/api\/expense\/([a-z-]+)$/)
    return m && ops.post ? [{ call: m[1]!, power: ops.post['x-cella-power'] }] : []
  })
  const beyond = commands.filter((c) => c.power && !held.has(c.power))
  assert.ok(beyond.length > 0, `some expense command is beyond his powers: ${JSON.stringify(commands)} ${[...held]}`)
  assert.ok(beyond.length < commands.length, 'and some is not')

  const listed = await cella('expense')
  assert.equal(listed.code, 0, listed.err)
  for (const c of commands) {
    const line = new RegExp(`^ {2}${c.call} +the command `, 'm')
    if (beyond.includes(c)) {
      assert.doesNotMatch(listed.out, line, `${c.call} needs ${c.power}, which he holds none of`)
    } else {
      assert.match(listed.out, line, `${c.call} is his to make`)
    }
  }
  assert.match(listed.out, new RegExp(`and ${beyond.length} commands? your powers do not reach; --all lists`))

  const all = await cella('expense', '--all')
  assert.equal(all.code, 0, all.err)
  for (const c of beyond) {
    assert.match(all.out, new RegExp(`^ {2}${c.call} .*\\(needs ${c.power}\\)$`, 'm'))
  }
  assert.ok(existsSync(join(env.XDG_CACHE_HOME, 'cella', `${thomas}.openapi.json`)), 'the description is kept')
  const kept = JSON.parse(readFileSync(join(env.XDG_CACHE_HOME, 'cella', `${thomas}.openapi.json`), 'utf8')) as { info: { version: string } }
  const res = await fetch(`${shell.base}/api/membership/powers`, { headers: { cookie: await shell.signIn(thomas) } })
  assert.equal(res.headers.get('cella-description'), kept.info.version, 'by the fingerprint each answer names')
})

test('a dry run of a submit prints what would apply and Yusuf’s refusal with its reason, logging nothing; the real call applies his own, prints the same refusal and exits 1', async () => {
  const ids = ['ex-0002', 'ex-0005']
  const was = await status(ids)
  const before = await entries()
  const dry = await cella('expense', 'submit', '--expense', 'ex-0002', '--expense', 'ex-0005', '--dry-run')
  assert.equal(dry.code, 1, dry.out + dry.err)
  assert.match(dry.out, /^applied: ex-0002$/m)
  const refusal = dry.out.match(/^refused: ex-0005: (.*ex-0005.*)$/m)
  assert.ok(refusal, dry.out)
  assert.match(dry.out, /^dry run: nothing was signed or logged; unjudged: .*expense\.submits/m)
  assert.equal(await entries(), before, 'no entry')
  assert.deepEqual(await status(ids), was, 'every expense is as it was')

  const real = await cella('-v', 'expense', 'submit', '--expense', 'ex-0002', '--expense', 'ex-0005')
  assert.equal(real.code, 1, real.out + real.err)
  assert.match(real.out, /^applied: ex-0002, entry \d+$/m)
  assert.ok(real.out.includes(`refused: ex-0005: ${refusal[1]}`), `the same refusal, word for word:\n${real.out}`)
  assert.match(real.err, /^signed expense:expense:submit: /m, '-v prints the request it signed')
  assert.equal(await entries(), before + 1, 'one entry')
  assert.notEqual((await status(['ex-0002']))['ex-0002'], was['ex-0002'], 'his expense is submitted')
})

test('a call of one prints its op and entry and exits 0; a query prints its JSON; an unknown call is a usage error', async () => {
  const before = await entries()
  const title = 'Made from the terminal'
  const made = await cella('task', 'create', '--form', 'tasks.create', '--title', title, '--priority', 'high')
  assert.equal(made.code, 0, made.out + made.err)
  assert.match(made.out, /^applied: task:task:create, entry \d+$/m)
  assert.equal(await entries(), before + 1)
  assert.equal((await one<{ n: number }>('SELECT count(*)::int AS n FROM task.task WHERE title = $1', [title])).n, 1, 'the task is made')

  const powers = await cella('membership', 'powers')
  assert.equal(powers.code, 0, powers.err)
  assert.ok(Array.isArray(JSON.parse(powers.out)), 'the query’s rows, as JSON')

  const unknown = await cella('expense', 'frobnicate')
  assert.equal(unknown.code, 2, unknown.out + unknown.err)
  assert.match(unknown.err, /serves no call expense frobnicate; `cella expense` lists its calls/)
})

test('a command’s help lists its flags, the fields its form declares, each with its kind; a flag it does not declare is a usage error, exit 2, before anything is signed', async () => {
  const help = await cella('expense', 'capture', '--help')
  assert.equal(help.code, 0, help.err)
  for (const [flag, kind] of [['day', 'date'], ['label', 'text'], ['category', 'text'], ['net', 'money'], ['vat', 'money'], ['receipt', 'text']]) {
    assert.match(help.out, new RegExp(`^ {2}--${flag} <${kind}>`, 'm'), `--${flag} is listed as a ${kind}`)
  }
  // Its categories are its jurisdiction's data, which only the database
  // knows: the flag lists none, and capture refuses one outside them.
  assert.match(help.out, /^ {2}--category <text> {2}required$/m)
  assert.match(help.out, /^ {2}--net <money> {2}required, in the base currency$/m)
  assert.match(help.out, /^ {2}--expense <id> {2}the record it is on/m)
  const before = await entries()
  const wrong = await cella('-v', 'expense', 'capture', '--day', '2026-10-24', '--label', 'Train', '--category', '6251', '--net', '12', '--note', 'late')
  assert.equal(wrong.code, 2, wrong.out + wrong.err)
  assert.match(wrong.err, /--note is no flag of cella expense capture; it takes --category, --day, --label, --net, --receipt, --vat/)
  assert.doesNotMatch(wrong.err, /^signed /m, 'nothing signed')
  assert.equal(await entries(), before, 'no entry')
})

test('core’s commands list their declared fields as flags too: a circle’s view save and a mandate’s grant', async () => {
  const view = await cella('circle', 'save', '--help')
  assert.equal(view.code, 0, view.err)
  for (const flag of ['collection', 'name', 'spec']) {
    assert.match(view.out, new RegExp(`^ {2}--${flag} <text> {2}required$`, 'm'), `--${flag} is listed, required`)
  }
  assert.match(view.out, /^ {2}--published <text> {2}one of true, false$/m)
  const grant = await cella('circle-person', 'grant', '--help')
  assert.equal(grant.code, 0, grant.err)
  assert.match(grant.out, /^ {2}--scope <text>$/m)
  assert.match(grant.out, /^ {2}--term <number>$/m)
})

test('a governance command lists its declared fields as flags, a family a flag for each of its names: a motion’s proposal and a stance', async () => {
  const propose = await cella('motion', 'propose', '--form', 'motions.propose', '--help')
  assert.equal(propose.code, 0, propose.err)
  for (const flag of ['circle', 'title']) {
    assert.match(propose.out, new RegExp(`^ {2}--${flag} <text> {2}required$`, 'm'), `--${flag} is listed, required`)
  }
  assert.match(propose.out, /^ {2}--deadline <date> {2}required$/m)
  assert.match(propose.out, /^ {2}--kind <text>$/m)
  assert.match(propose.out, /^ {2}--arg\.<name> <text> {2}one for each of its names$/m)
  const vote = await cella('motion', 'vote', '--help')
  assert.equal(vote.code, 0, vote.err)
  assert.match(vote.out, /^ {2}--stance <text> {2}required, one of object, abstain, consent, against, for$/m)
})
