// The demo's template and its front, `cella demo serve`, as a host's units
// run them (nix/module.nix), over a cluster of their own: its Postgres
// lets the front's role, `demo_front`, into `postgres` alone, and each
// copy's role, by the password only its server holds, into its own
// database alone, as the module's rules say. The template, built by
// `cella demo template`, is closed to every connection and labelled; a
// demo drops no database that is not its own, a coop's refused as a copy
// and as a template; and the template built again from nothing holds the
// same log, both verifying.
//
// The front serves each visitor a copy of their own, with the limits a
// visiting demo's host gives it: a request with no cookie is shown its
// copy loading and makes none, a cross-site start is refused, two
// visitors get two copies and one's write, its log verifying, reaches
// neither the other's nor the template; a copy's role reaches its own
// database alone and is
// no superuser; an address holds as many copies as it may, an IPv6 one
// counted by its /64; Reset now drops a copy for a fresh one; at the cap
// a newcomer ends the idlest, and a spare start, as `cella smoke`'s, ends
// none; a write takes no body past 2 MB nor one of
// no stated length, and parallel uploads pass a copy's quota by one at
// most; a copy past its storage takes no write and past twice it ends; a
// copy idle past its span ends, leaving no database, role, server or
// socket; a busy one still ends at its lifetime once its first member
// signs in; a front killed outright, with its copies' servers or alone,
// has its copies ended by the next; and a room's Share this copy link, its leases and its sessions hold
// for every browser in it. Its cluster's autovacuum visits each database
// every second, so a copy's drop meets a worker there, as a host's does
// now and then, and ends it with the copy. It runs under a TMPDIR of 150
// bytes, longer than a Unix socket's path may hold, as a gates run's may
// be, and its cluster and every copy's server still start, their sockets in the
// cluster's own short directory. Each member signs in and writes as
// `_e2e/probe.ts` does, with their TEST-ONLY device. What a host's
// configuration holds, the front's unit, its limits and Postgres's rules
// for it, is the module's check (nix/check.nix); a host running is
// proven by `cella smoke` ([releases](../../../../../../_corpus/doc/operations.md#releases)).
// covers: core

import { after, before, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import pg from 'pg'
import { cella, cluster, type Cluster } from './cluster.ts'

const run = promisify(execFile)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const notice = "This is a prototype environment for demo purposes and can't be used for real work."
const probeTs = new URL('./probe.ts', import.meta.url).pathname
const sessionProbeTs = new URL('./session-probe.ts', import.meta.url).pathname
const build = new URL('../build', import.meta.url).pathname
const COPY = /^demo_v_[0-9a-f]{16}$/

let host: Cluster
let su: pg.Client
let port = 0
let front = ''
let server: ChildProcess | undefined
// What the running front has said, its log and its copies' servers', so
// a refusal it answers is read beside the reason it logged.
let said = ''
// The variables every tool run here reaches the cluster by, its socket
// and its superuser, never the worker's.
let env: Record<string, string> = {}

// What the module's setup makes the front's role, and the rules by which
// its Postgres lets the front and each copy in (nix/module.nix).
const frontRole = `
  CREATE ROLE demo_front;
  ALTER ROLE demo_front LOGIN CREATEDB CREATEROLE NOSUPERUSER NOBYPASSRLS NOREPLICATION CONNECTION LIMIT 8;
  GRANT cella_app TO demo_front WITH ADMIN TRUE, INHERIT FALSE, SET FALSE;
  GRANT SET ON PARAMETER cella.clock, cella.scope, cella.timezone, temp_file_limit TO demo_front;`
const hba = [
  'local postgres demo_front trust',
  'local all demo_front reject',
  'local sameuser /^demo_v_[0-9a-f]{16}$ scram-sha-256',
  'local all /^demo_v_[0-9a-f]{16}$ reject',
  'local all all trust',
  '',
].join('\n')

const free = () =>
  new Promise<number>((resolve) => {
    const s = createServer()
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port
      s.close(() => resolve(p))
    })
  })

const url = (db: string) => `postgresql://postgres@/${db}?host=${encodeURIComponent(host.dir)}&port=5432`

// A TMPDIR of 150 bytes, which the scenario and every process it starts
// inherit, and the one it stands in for.
const outer = process.env.TMPDIR
const shallow = mkdtempSync(join(tmpdir(), 'cella-deep-'))
const deep = join(shallow, 'd'.repeat(150 - shallow.length - 1))

before(async () => {
  mkdirSync(deep)
  assert.equal(deep.length, 150)
  process.env.TMPDIR = deep
  assert.equal(tmpdir(), deep)
  host = await cluster()
  assert.ok(!host.dir.startsWith(deep), 'the cluster made its directory under TMPDIR')
  env = { PGHOST: host.dir, PGPORT: '5432', PGUSER: 'postgres', PGDATABASE: 'postgres' }
  cella(['key', 'init', host.keys.notary])
  cella(['key', 'init', '--vault', host.keys.vault])
  writeFileSync(join(host.dir, 'pg', 'pg_hba.conf'), hba)
  su = await host.client('postgres')
  await su.query('SELECT pg_reload_conf()')
  // A worker in each database every second, never each minute as on a
  // host, so the front's drops meet one.
  await host.set('autovacuum_naptime', '1')
  port = await free()
  front = `http://127.0.0.1:${port}`
})

after(async () => {
  await stopFront()
  await su?.end()
  host?.stop()
  if (outer === undefined) delete process.env.TMPDIR
  else process.env.TMPDIR = outer
  rmSync(shallow, { recursive: true, force: true })
})

const one = async (db: string, sql: string) => {
  const c = await host.client(db)
  try {
    // A query of several statements answers each; the last is read.
    const out = (await c.query(sql)) as pg.QueryResult | pg.QueryResult[]
    return [out].flat().at(-1)!.rows[0]
  } finally {
    await c.end()
  }
}
const copies = async () => (await su.query<{ datname: string }>("SELECT datname FROM pg_database WHERE datname ~ '^demo_v_' ORDER BY 1")).rows.map((r) => r.datname)
const roles = async () => (await su.query<{ rolname: string }>("SELECT rolname FROM pg_roles WHERE rolname ~ '^demo_v_' ORDER BY 1")).rows.map((r) => r.rolname)
const head = async (db: string) => Number((await one(db, 'SELECT n FROM cella.head')).n)
const comment = async (db: string) => (await su.query<{ c: string | null }>("SELECT shobj_description(oid, 'pg_database') AS c FROM pg_database WHERE datname = $1", [db])).rows[0]?.c ?? ''

// ---------------------------------------------------------------- the template

it('the template is built, closed to every connection, and a copy of it is labelled one', async () => {
  cella(['demo', 'template', '--url', url('demo_template'), '--scenario', 'authority-walk'], env)
  const t = await su.query("SELECT datistemplate AND NOT datallowconn AS closed FROM pg_database WHERE datname = 'demo_template'")
  assert.equal(t.rows[0]?.closed, true, 'the template is open to connections')
  cella(['demo', 'copy', 'first', '--url', url('demo_template')], env)
  assert.match(await comment('first'), /^a copy of demo_template: cella demo template: /)
})

it("a demo drops no database that is not its own: a coop's is refused as a copy and as a template", async () => {
  await su.query('CREATE DATABASE coop')
  await one('coop', 'CREATE TABLE kept (n int); INSERT INTO kept VALUES (1)')
  assert.throws(() => cella(['demo', 'copy', 'coop', '--url', url('demo_template'), '--replace'], env), (e: { stderr?: string; stdout?: string }) => /is not a copy of demo_template/.test(`${e.stderr}${e.stdout}`))
  assert.throws(() => cella(['demo', 'template', '--again', '--url', url('coop')], env), (e: { stderr?: string; stdout?: string }) => /is not a template/.test(`${e.stderr}${e.stdout}`))
  assert.equal((await one('coop', 'SELECT n FROM kept')).n, 1)
})

it('the template, built again from nothing, holds the same log, and both verify', async () => {
  cella(['demo', 'template', '--again', '--url', url('demo_template'), '--scenario', 'authority-walk'], env)
  cella(['demo', 'copy', 'second', '--url', url('demo_template')], env)
  const ops = "SELECT string_agg(n || ' ' || op || ' ' || date, ',' ORDER BY n) AS ops FROM cella.log"
  const first = (await one('first', ops)).ops
  const second = (await one('second', ops)).ops
  assert.ok(first, 'the first copy holds no log')
  assert.equal(first, second, "the two templates' logs differ")
  cella(['log', 'verify', '--url', url('first')], env)
  cella(['log', 'verify', '--url', url('second')], env)
  await su.query('DROP DATABASE first')
  await su.query('DROP DATABASE second')
  await su.query(frontRole)
})

// ------------------------------------------------------------------- the front

// Started as the module's unit starts it, logging in as `demo_front`, with
// a visiting demo's limits: two copies, each ending 90 s idle or 150 s
// past its first sign-in, storing 4 MiB, one to an address.
async function startFront() {
  const sockets = join(host.dir, 'sockets')
  mkdirSync(sockets, { recursive: true })
  const child = spawn(
    process.env.CELLA_BIN!,
    ['demo', 'serve', '--template', 'demo_template', '--server', build, '--port', String(port), '--sockets', sockets, '--trust-proxy', '--disk', host.dir,
      '--cap', '2', '--per-address', '1', '--idle', '90', '--lifetime', '150', '--evict-after', '1', '--min-age', '1', '--browser-idle', '300', '--memory', '512', '--storage', '4'],
    { env: { ...process.env, ...env, PGUSER: 'demo_front', CELLA_RELEASE: 'e2e-release' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true },
  )
  said = ''
  child.stdout!.on('data', (d: Buffer) => (said += d.toString()))
  child.stderr!.on('data', (d: Buffer) => (said += d.toString()))
  server = child
  for (let i = 0; i < 300; i++) {
    if (child.exitCode !== null) {
      throw new Error(`the front exited before it answered:\n${said}`)
    }
    try {
      if ((await get('', '/_demo/health')).status === 200) return
    } catch {
      // not listening yet
    }
    await sleep(200)
  }
  throw new Error(`the front never answered its health check:\n${said}`)
}

// The front and every copy's server it started, killed outright, as a
// unit's whole group is; or stopped as its unit stops it, the front alone
// signalled.
async function killFront() {
  const child = server
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const gone = new Promise((r) => child.once('exit', r))
  process.kill(-child.pid!, 'SIGKILL')
  await gone
  server = undefined
}
async function stopFront() {
  const child = server
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const gone = new Promise((r) => child.once('exit', r))
  child.kill('SIGTERM')
  const late = setTimeout(() => process.kill(-child.pid!, 'SIGKILL'), 60_000)
  await gone
  clearTimeout(late)
  server = undefined
}

// Each visitor: the cookie the front set them, sent back as a browser
// sends it, and the address the host's proxy would forward.
const jar = new Map<string, string>()
const IP: Record<string, string> = {}

interface Answer {
  status: number
  headers: Record<string, string | string[] | undefined>
  text: string
}

function send(who: string, method: string, path: string, opts: { headers?: Record<string, string>; body?: Buffer | string; chunked?: boolean; session?: string; refused?: boolean } = {}): Promise<Answer> {
  const cookie = [jar.get(who) ? `__Host-cella-visitor=${jar.get(who)}` : '', opts.session ?? ''].filter(Boolean).join('; ')
  const headers: Record<string, string> = { 'x-forwarded-for': IP[who] ?? '10.0.0.9', ...(cookie ? { cookie } : {}), ...opts.headers }
  if (opts.body !== undefined && !opts.chunked) {
    headers['content-length'] = String(Buffer.byteLength(opts.body))
  }
  return new Promise((resolve, reject) => {
    const req = request(`${front}${path}`, { method, headers }, (res) => {
      const parts: Buffer[] = []
      res.on('data', (d: Buffer) => parts.push(d))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, text: Buffer.concat(parts).toString() }))
      res.on('error', reject)
    })
    req.on('error', (e) => reject(e))
    // A body the front refuses by its headers alone, past `--upload` or of
    // no stated length, is answered before any of it is read, and the
    // connection closed: its headers alone are sent, and the answer read.
    if (opts.refused) {
      req.flushHeaders()
      req.once('response', (res) => res.once('end', () => req.destroy()))
      return
    }
    if (opts.body !== undefined) {
      if (opts.chunked) {
        const body = Buffer.from(opts.body)
        for (let i = 0; i < body.length; i += 65536) req.write(body.subarray(i, i + 65536))
      } else {
        req.write(opts.body)
      }
    }
    req.end()
  })
}
const get = (who: string, path: string) => send(who, 'GET', path)
const kept = (who: string, out: Answer) => {
  const set = [out.headers['set-cookie'] ?? []].flat().map((c) => /^__Host-cella-visitor=([A-Za-z0-9_-]+);.*Secure/i.exec(c)).find(Boolean)
  if (set) jar.set(who, set[1]!)
  return out.status
}
const post = (who: string, path: string, opts: { origin?: string; body?: Buffer | string; chunked?: boolean; session?: string; refused?: boolean } = {}) =>
  send(who, 'POST', path, { headers: { origin: opts.origin ?? front }, body: opts.body, chunked: opts.chunked, session: opts.session, refused: opts.refused })
const start = async (who: string, path = '/_demo/start') => kept(who, await post(who, path))
const page = async (who: string, path: string) => {
  const out = await get(who, path)
  assert.equal(out.status, 200, `${path} answered ${out.status} to ${who}`)
  return out.text
}

// A first visit: the page saying the copy is loading, its script's POST,
// then the sign-in of the visitor's own copy.
async function visit(who: string, ip: string) {
  IP[who] = ip
  const before = new Set(await copies())
  assert.match(await page(who, '/'), /Loading demo environment/, 'no page saying the copy is loading')
  const started = await post(who, '/_demo/start')
  assert.equal(kept(who, started), 200, `no copy was made: ${started.status} ${started.text.trim()}\nthe front said, last:\n${said.slice(-4000)}`)
  const signin = await page(who, '/sign-in')
  const made = (await copies()).filter((c) => !before.has(c))
  assert.equal(made.length, 1, `${made} made, not one copy`)
  return { db: made[0]!, signin }
}

// The front's own children, each a copy's server, and the password the
// server for `db` logs in with, read from its environment as the host's
// superuser may.
async function children() {
  try {
    return (await run('pgrep', ['-P', String(server!.pid)])).stdout.split('\n').filter(Boolean)
  } catch {
    return []
  }
}
async function password(db: string) {
  for (const pid of await children()) {
    let environ = ''
    try {
      environ = readFileSync(`/proc/${pid}/environ`, 'utf8')
    } catch {
      continue
    }
    const found = new RegExp(`(?:^|\\0)DATABASE_URL=postgresql://${db}:([^@]+)@/${db}\\?`).exec(environ)
    if (found) return decodeURIComponent(found[1]!)
  }
  throw new Error(`no server serves ${db}`)
}

// Signs `who` in to their copy `db` as a member, with their TEST-ONLY
// device, and writes, as `_e2e/probe.ts` does; or opens a session alone
// and returns its cookie, as `_e2e/session-probe.ts` does.
async function probe(db: string, who: string, script = probeTs) {
  // With no copy named, the PG* variables reach the cluster's own
  // database, and the probe fails there for a reason not the scenario's.
  assert.ok(db, `${who} has no copy to probe: the test that made it failed first`)
  const { stdout } = await run(process.execPath, [script, front], { env: { ...process.env, ...env, PGDATABASE: db, PROBE_COOKIE: `__Host-cella-visitor=${jar.get(who)}` } })
  return stdout.trim()
}
async function probeRefused(db: string, who: string) {
  try {
    await probe(db, who)
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string }
    return `${err.stdout}${err.stderr}`
  }
  assert.fail(`${who} signed in to ${db}, which another browser holds`)
}

async function fill(db: string, mib: number) {
  await one(db, `CREATE TABLE IF NOT EXISTS public.filler (b text STORAGE EXTERNAL); INSERT INTO public.filler SELECT string_agg(md5(random()::text), '') FROM generate_series(1, 32), generate_series(1, ${mib} * 1024) g GROUP BY g`)
}

async function until(what: string, ms: number, ok: () => Promise<boolean>) {
  const begun = Date.now()
  while (!(await ok())) {
    assert.ok(Date.now() - begun < ms, `${what} within ${ms / 1000} s`)
    await sleep(1000)
  }
}

let a = ''
let a2 = ''
let b = ''
let base = 0

it('a request with no cookie is shown its copy loading, and makes none; a cross-site start is refused', async () => {
  await startFront()
  assert.match((await get('x', '/_demo/health')).text, /^0 of 2$/m)
  assert.equal((await get('x', '/_cella/release')).text, 'e2e-release\n', 'the front says the commit it runs')
  assert.match(await page('x', '/inbox'), /Loading demo environment/)
  assert.deepEqual(await copies(), [], 'a GET made a copy')
  assert.match(await page('x', '/robots.txt'), /^Disallow: \/$/m)
  const out = await post('x', '/_demo/start', { origin: 'http://elsewhere.example' })
  assert.equal(out.status, 403, `a cross-site start answered ${out.status}`)
  assert.deepEqual(await copies(), [])
})

it("a visitor's first visit copies the template into a scope of their own, marked a copy, under the banner", async () => {
  const visited = await visit('a', '10.0.0.1')
  a = visited.db
  assert.match(a, COPY)
  assert.match(await comment(a), /^a copy of demo_template: cella demo template: /)
  const signin = visited.signin
  assert.ok(signin.includes('Demo members') && signin.includes('Camille Martin'), "the copy's sign-in offers no demo members")
  assert.ok(signin.includes(notice), "the copy's sign-in wears no prototype notice")
  assert.ok(signin.includes('yours alone'), "the banner says nothing of the visitor's copy")
  assert.ok(signin.includes('Reset'), 'the banner offers no Reset')
  // No one has signed in yet, so the room's own lifetime is not counting;
  // the strip still warns of the idle reset, 90 s away, already inside its
  // last two minutes.
  assert.ok(signin.includes('minutes idle') && signin.includes('0:01:30'), 'the banner says nothing of when the copy resets')
})

it("a second visitor gets a copy of their own; the first one's write changes neither theirs nor the template", async () => {
  b = (await visit('b', '10.0.0.2')).db
  assert.notEqual(a, b)
  assert.deepEqual((await copies()).sort(), [a, b].sort())
  base = await head(b)
  assert.equal(await head(a), base, 'two fresh copies differ')
  await probe(a, 'a')
  assert.ok((await head(a)) > base, "the first visitor's write did not reach their copy")
  cella(['log', 'verify', '--url', url(a)], env)
  assert.equal(await head(b), base, "the first visitor's write reached the second's copy")
  // The template is closed to every connection, so it is read the way a
  // fresh copy would read it: by copying it again, straight past the
  // front and its cap.
  cella(['demo', 'copy', 'template_check', '--url', url('demo_template')], env)
  assert.equal(await head('template_check'), base, "the first visitor's write reached the template")
  await su.query('DROP DATABASE template_check')
})

it("a copy's role reaches its own database alone, and is no superuser", async () => {
  const pw = await password(a)
  const login = async (db: string) => {
    const c = new pg.Client({ host: host.dir, port: 5432, user: a, password: pw, database: db })
    try {
      await c.connect()
      await c.end()
      return true
    } catch {
      return false
    }
  }
  assert.ok(await login(a), "the copy's role cannot reach its own copy")
  for (const db of [b, 'postgres', 'demo_template']) {
    assert.ok(!(await login(db)), `the copy's role reaches ${db}`)
  }
  const r = await su.query("SELECT bool_and(NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) AS plain FROM pg_roles WHERE rolname ~ '^demo_v_'")
  assert.equal(r.rows[0]?.plain, true)
})

it('an address holds as many copies as it may, and refused attempts cost it nothing', async () => {
  IP['a-again'] = '10.0.0.1'
  for (let i = 0; i < 3; i++) {
    assert.equal(await start('a-again'), 429, 'an address took a second copy')
  }
  assert.deepEqual((await copies()).sort(), [a, b].sort())
})

it('Reset now drops the copy and makes a fresh one, the earlier cookie naming none', async () => {
  const old = jar.get('a')!
  await sleep(21_000)
  assert.equal(await start('a', '/_demo/reset'), 303, 'Reset now made no fresh copy')
  assert.notEqual(jar.get('a'), old, 'Reset now kept the cookie')
  const fresh = (await copies()).filter((c) => c !== a && c !== b)
  assert.equal(fresh.length, 1)
  assert.ok(!(await copies()).includes(a) && !(await roles()).includes(a), `${await copies()} ${await roles()}`)
  a2 = fresh[0]!
  assert.equal(await head(a2), base, "the fresh copy is not the template's")
  jar.set('a-old', old)
  IP['a-old'] = '10.0.0.1'
  assert.match(await page('a-old', '/'), /Your earlier copy was reset\./)
  assert.match(await page('a', '/sign-in'), /Reset/)
})

let c = ''

it('at the cap a spare start ends no copy, and a newcomer ends the copy idle longest', async () => {
  await page('a', '/sign-in')
  await sleep(2000)
  IP.spare = '10.0.0.4'
  const spare = await send('spare', 'POST', '/_demo/start', { headers: { origin: front, 'x-cella-spare': '1' } })
  assert.equal(spare.status, 503, `a spare start at the cap answered ${spare.status}`)
  assert.deepEqual((await copies()).sort(), [a2, b].sort(), 'a spare start ended a copy')
  c = (await visit('c', '10.0.0.3')).db
  assert.deepEqual((await copies()).sort(), [a2, c].sort(), `the idlest, ${b}, is not the one ended`)
  assert.ok(!(await roles()).includes(b))
})

it('a write takes no body past 2 MB, nor one of no stated length', async () => {
  const big = Buffer.alloc(3_000_000, 7)
  assert.equal((await post('c', '/session', { body: big, refused: true })).status, 413)
  assert.equal((await post('c', '/session', { body: big, chunked: true, refused: true })).status, 411)
  assert.ok((await copies()).includes(c))
})

it('parallel uploads to one copy pass its quota by one upload at most', async () => {
  const mid = Buffer.alloc(1_500_000, 7)
  const codes = await Promise.all(Array.from({ length: 12 }, () => post('c', '/session', { body: mid }).then((o) => o.status)))
  const through = codes.filter((s) => s !== 503 && s !== 507)
  assert.ok(codes.includes(507), `no upload past the quota was refused: ${codes}`)
  // 4 MiB holds two of 1.5 MB; one more is the most it may pass by.
  assert.ok(through.length <= 3, `${through.length} uploads of 1.5 MB were let into a copy of 4 MiB: ${codes}`)
})

it('a copy past its storage takes no write and says why, and past twice it ends, largest first', async () => {
  await fill(c, 6)
  // fill() writes straight to the database, past the front's own tracking
  // of what landed; past its 2 s reading cache, the next write finds it
  // measured afresh.
  await sleep(3000)
  const out = await post('c', '/session', { body: 'x=1' })
  assert.equal(out.status, 507, `a full copy answered ${out.status}`)
  assert.match(out.text, /Reset now for a fresh one/)
  assert.match(await page('c', '/sign-in'), /Camille Martin/, 'a full copy no longer reads')
  await fill(c, 4)
  // The front drops a copy's role after its database, so both are waited
  // for; a2, idle since the scenarios before, is kept busy meanwhile, or
  // under the box's load its idle span ends it before c does.
  await until(`${c} ends, its database and its role`, 120_000, async () => {
    await get('a', '/sign-in')
    return !(await copies()).includes(c) && !(await roles()).includes(c)
  })
  assert.ok((await copies()).includes(a2), `${a2} ended while ${c} was waited for`)
})

it('an IPv6 address is counted by its /64', async () => {
  IP.v6a = '2001:db8::1'
  IP.v6b = '2001:db8::2'
  IP.v6c = '2001:db8:0:1::1'
  assert.equal(await start('v6a'), 200)
  assert.equal(await start('v6b'), 429, 'a second address of the same /64 took a copy')
  assert.equal(await start('v6c'), 200, 'another /64 was refused')
  assert.equal((await copies()).length, 2)
})

it('a copy idle past its span ends, leaving no database, role, server or socket', async () => {
  await until('every idle copy ends', 240_000, async () => (await copies()).length === 0)
  assert.deepEqual(await roles(), [])
  assert.deepEqual(await children(), [], 'a copy left its server running')
  assert.deepEqual(readdirSync(join(host.dir, 'sockets')), [], 'a copy left its socket')
  assert.match(await page('c', '/'), /Your earlier copy was reset\./)
})

it('a copy kept busy still ends at its lifetime, once its first member has signed in', async () => {
  const g = (await visit('g', '10.0.0.7')).db
  // The room's lifetime starts at its first sign-in, not at /_demo/start:
  // busy with no one signed in, it would never end on its lifetime at all,
  // only idle, so this signs in once first.
  await probe(g, 'g')
  const begun = Date.now()
  while ((await copies()).includes(g)) {
    assert.ok(Date.now() - begun < 240_000, 'a busy copy outlived its lifetime')
    await get('g', '/sign-in')
    await sleep(10_000)
  }
  const lived = Math.round((Date.now() - begun) / 1000)
  assert.ok(lived > 100, `a busy copy ended after ${lived} s, before its lifetime`)
})

it("the front, killed and restarted, ends every copy the killed one left, its copies' servers killed with it or not", async () => {
  // A connection as the copy's own role still open at the restart, as a
  // killed server's may be for a moment: the next front ends it with the
  // copy.
  const f = (await visit('f', '10.0.0.8')).db
  const held = new pg.Client({ host: host.dir, port: 5432, user: f, password: await password(f), database: f })
  let cut: Error | undefined
  held.on('error', (e) => (cut = e))
  await held.connect()
  await killFront()
  assert.equal((await copies()).length, 1, 'the killed front ended its copy itself')
  assert.equal((await held.query('SELECT 1 AS up')).rows[0]?.up, 1, "the copy's connection closed with the front")
  await startFront()
  assert.deepEqual(await copies(), [], 'the next front left a copy the killed one made, a connection still open to it')
  assert.deepEqual(await roles(), [], "the next front left a copy's role")
  await until('the connection to the ended copy closes', 10_000, async () => cut !== undefined || (await held.query('SELECT 1').then(() => false, () => true)))
  await held.end().catch(() => {})
  // The front alone killed, as `systemctl kill --kill-whom=main` kills a
  // unit's main process: it ends nothing, and its copies' servers outlive
  // it until its unit, its main process gone, kills what is left of it
  // (`KillMode=mixed`), as here, before the next front starts.
  await visit('f2', '10.0.0.10')
  const killed = server!
  const gone = new Promise((r) => killed.once('exit', r))
  process.kill(killed.pid!, 'SIGKILL')
  await gone
  server = undefined
  assert.equal((await copies()).length, 1, 'the killed front ended its copy itself')
  assert.ok((await run('pgrep', ['-g', String(killed.pid)])).stdout.trim(), "the copy's server died with the front")
  process.kill(-killed.pid!, 'SIGKILL')
  await until("the killed servers' connections close", 30_000, async () => (await su.query("SELECT 1 FROM pg_stat_activity WHERE usename ~ '^demo_v_'")).rowCount === 0)
  await startFront()
  assert.deepEqual(await copies(), [], 'the next front left a copy the front killed alone made')
  assert.deepEqual(await roles(), [], "the next front left that copy's role")
})

let p = ''
let code = ''

it("a room's Share this copy link carries its code in the fragment, which a GET never reads", async () => {
  const visited = await visit('p', '10.0.0.20')
  p = visited.db
  const found = /\/_demo\/join#([A-Za-z0-9_-]+)/.exec(visited.signin)
  assert.ok(found, 'the banner offers no Share this copy link, its code in the fragment')
  code = found[1]!
  IP.p2 = IP.p3 = IP.p4 = '10.0.0.20'
  assert.equal((await get('p2', '/_demo/join')).status, 200, 'the join page itself answers nothing of a code')
  assert.equal((await get('p2', `/_demo/join?code=${code}`)).status, 200, 'the join page is served all the same')
  assert.deepEqual(await copies(), [p], 'opening the join page made a copy')
})

it("posting the code same-origin joins the room, not counted against its address' limits", async () => {
  assert.equal(kept('p2', await post('p2', '/_demo/join', { body: code })), 303, 'posting the code did not join the room')
  assert.deepEqual(await copies(), [p], 'joining made a copy of its own')
  const joined = await page('p2', '/sign-in')
  assert.ok(joined.includes('Camille Martin') && joined.includes(notice), 'the joined browser does not read the same room')
  assert.ok(joined.includes(code), "the joined browser's own banner still offers the room's link")
  assert.equal(await start('p2'), 200, 'the joined browser has no room of its own')
  assert.deepEqual(await copies(), [p], 'asking again made a copy')
  assert.equal(kept('p3', await post('p3', '/_demo/join', { body: 'wrong' })), 404, 'a wrong code was not refused')
})

it("a cross-origin post of a room's code is refused, as a cross-site start or reset is", async () => {
  assert.equal(kept('p4', await post('p4', '/_demo/join', { body: code, origin: 'http://elsewhere.example' })), 403)
  assert.ok(!jar.has('p4'), 'a refused cross-site join still set a cookie')
})

it("a fixture member is one browser's at a time in a room; a second browser already there is refused it", async () => {
  await probe(p, 'p')
  assert.match(await probeRefused(p, 'p2'), /signed in on another browser already/)
})

it('Reset now is refused unless its browser is alone in the room', async () => {
  await sleep(21_000)
  await page('p2', '/sign-in')
  assert.equal((await post('p', '/_demo/reset')).status, 409, 'Reset now succeeded although p2 is still in the room')
  assert.ok((await copies()).includes(p), 'a refused reset still ended the room')
})

it("a session authorizes only the browser that holds its member's lease, and a released lease ends it", async () => {
  // p's own session, opened on the lease it still holds: carried with p's
  // own visitor cookie, it reads a protected page; p2's visitor cookie,
  // which names no lease of camille's, reads none though it carries the
  // very same session cookie, as a copied one would.
  const session = await probe(p, 'p', sessionProbeTs)
  const authed = async (who: string) => (await send(who, 'GET', '/inbox', { session })).status
  assert.equal(await authed('p'), 200, "p's own session, holding its lease, did not read a protected page")
  assert.equal(await authed('p2'), 401, "p2, carrying p's session cookie but not its lease, still read a protected page")
  // p signs out: its lease released, freed for p2 to take, and the very
  // session that opened it authorizes nothing more, even presented again
  // as p's own browser would.
  assert.equal((await post('p', '/sign-out', { session })).status, 303, 'p could not sign out')
  assert.equal(await authed('p'), 401, 'a released lease still authorized the session it opened')
  await probe(p, 'p2')
  await stopFront()
  assert.deepEqual(await copies(), [], 'the front, stopped, left a copy')
})
