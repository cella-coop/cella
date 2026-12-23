// An agent acting through the MCP shell, end to end on a seeded Lanterne
// through the built shell: `cella mcp`'s entry spawned with node as an
// agent's harness spawns it, its JSON-RPC on stdio, pointed at the shell
// through a recording proxy, so every body it sends is read, its key kept
// in gnome-keyring's Secret Service as the operating system's keystore. On
// the first day Thomas brings the agent, scribe, in by his own signed
// write, circle-person:agent:add, operating it himself; the shell makes
// the agent's key in the keystore and names its device on stderr, and
// Thomas enrols it by his own write; the agent's write, its own profile, is refused
// with no mandate in force; Thomas grants it one for a day, and its write
// settles, its entry's receipt naming the shell's device. The next day,
// the machine and its keystore restarted, a fresh shell finds the same
// key in the keystore, with no enrolment, and
// renews the mandate silently, signed by the agent's key with no person
// signing in, before its write, which settles. Two days later, with no renewal between, the mandate has
// ended: no renewal settles and the write is refused. Thomas grants
// again and the write settles; he revokes, and the next is refused. He
// grants again and revokes the agent's device, and the next write is
// refused all the same. No body the shell sent holds a key but the
// device's public half. Nothing is staged around the notary, so its log
// folds into a fresh database that matches it row for row. Run by
// `cella test e2e mcp`.
// covers: core

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { createServer, type Server } from 'node:http'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'
import pg from 'pg'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)

const thomas = 'thomas@lanterne.example'
const scribe = 'scribe@lanterne.example'
const D = ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29']

const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0] as R
const head = async () => Number((await one<{ n: string }>('SELECT coalesce(max(n), 0) AS n FROM cella.log')).n)

// The entries after `n`, each with the device its receipt names.
const since = (n: number) =>
  all<{ n: string; op: string; actor: string; device: string | null }>(
    `SELECT l.n, l.op, l.actor, encode(r.device, 'hex') AS device FROM cella.log l LEFT JOIN cella.receipt r ON r.n = l.receipt WHERE l.n > $1 ORDER BY l.n`,
    [n],
  )

// Every request the shell sent, through the proxy, its body as sent.
const recorded: { method: string; path: string; body: string }[] = []
let proxy: Server
let proxied = ''

// A proxy in front of whichever server runs today, recording each request.
async function listen() {
  proxy = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const c of req) {
      chunks.push(c as Buffer)
    }
    const body = Buffer.concat(chunks).toString('utf8')
    recorded.push({ method: req.method ?? '', path: req.url ?? '', body })
    const headers: Record<string, string> = {}
    for (const k of ['cookie', 'content-type', 'accept']) {
      if (req.headers[k]) {
        headers[k] = String(req.headers[k])
      }
    }
    const answered = await fetch(`${shell.base}${req.url}`, { method: req.method, headers, ...(body ? { body } : {}), redirect: 'manual' })
    const out: Record<string, string | string[]> = { 'content-type': answered.headers.get('content-type') ?? 'application/json' }
    const cookies = answered.headers.getSetCookie()
    if (cookies.length) {
      out['set-cookie'] = cookies
    }
    res.writeHead(answered.status, out)
    res.end(Buffer.from(await answered.arrayBuffer()))
  })
  await new Promise<void>((r) => proxy.listen(0, '127.0.0.1', r))
  proxied = `http://127.0.0.1:${(proxy.address() as { port: number }).port}`
}

// The keystore the shells keep the agent's key in: a D-Bus session bus
// and gnome-keyring's Secret Service on it, in the foreground, their
// keyring on disk in a fresh directory, ended by their PIDs and started
// again on the same keyring as a machine restarts. As the MCP shell's
// unit tests start theirs (`../../mcp/_tests/secrets.ts`): the bus on an
// abstract socket and gnome-keyring's control socket at a path relative
// to the directory, since a socket's path holds 107 bytes and the merge
// pass's temporary directory leaves no room for one; and each wait
// within `LIMIT`, a daemon that does not answer stopped with the others
// and named, with what it said.
const keys = { dir: '', bus: '', daemons: [] as ChildProcess[] }
const LIMIT = 5000

// The first line `name`, spawned, prints that `wanted` matches, within
// `LIMIT`, or an error naming it and what it said.
function answered(name: string, child: ChildProcess, wanted: (line: string) => boolean): Promise<void> {
  let said = ''
  child.stderr!.on('data', (c) => (said += c))
  return new Promise((resolve, reject) => {
    const fail = (why: string) => {
      clearTimeout(timer)
      reject(new Error(`${name} ${why}${said.trim() ? `, saying: ${said.trim()}` : ', saying nothing'}`))
    }
    const timer = setTimeout(() => fail(`did not answer within ${LIMIT} ms`), LIMIT)
    createInterface({ input: child.stdout! }).on('line', (line) => wanted(line) && (clearTimeout(timer), resolve()))
    child.once('exit', (code, signal) => fail(`exited ${code ?? signal} before it answered`))
    child.once('error', (e) => fail(`could not start: ${e.message}`))
  })
}

async function keystore() {
  keys.dir ||= await mkdtemp(join(tmpdir(), 'cella-mcp-e2e-'))
  keys.bus = `unix:abstract=${basename(keys.dir)}-${process.pid}`
  await mkdir(join(keys.dir, 'run'), { recursive: true, mode: 0o700 })
  const env = { ...process.env, HOME: keys.dir, XDG_DATA_HOME: join(keys.dir, 'data'), XDG_RUNTIME_DIR: join(keys.dir, 'run'), DBUS_SESSION_BUS_ADDRESS: keys.bus }
  try {
    const dbus = spawn('dbus-daemon', ['--session', `--address=${keys.bus}`, '--nofork', '--nopidfile', '--print-address'], { stdio: ['ignore', 'pipe', 'pipe'], env, cwd: keys.dir })
    keys.daemons = [dbus]
    await answered('dbus-daemon', dbus, (line) => line.startsWith('unix:'))
    const keyring = spawn('gnome-keyring-daemon', ['--foreground', '--components=secrets', '--unlock', '--control-directory=run/keyring'], { stdio: ['pipe', 'pipe', 'pipe'], env, cwd: keys.dir })
    keys.daemons.push(keyring)
    keyring.stdin!.end('test')
    await answered('gnome-keyring-daemon', keyring, (line) => line.startsWith('GNOME_KEYRING_CONTROL='))
    const until = Date.now() + LIMIT
    for (;;) {
      const said = await promisify(execFile)('secret-tool', ['lookup', 'application', 'cella', 'agent', 'probe'], { env, timeout: LIMIT }).then(
        () => '',
        (e: { killed?: boolean; stderr?: string }) => (e.killed ? `secret-tool did not answer within ${LIMIT} ms` : (e.stderr ?? '').trim()),
      )
      if (!said) {
        break
      }
      assert.ok(Date.now() < until, `gnome-keyring-daemon's Secret Service did not answer within ${LIMIT} ms: ${said}`)
      await new Promise((r) => setTimeout(r, 20))
    }
  } catch (e) {
    await unkeep()
    throw e
  }
}

async function unkeep() {
  for (const child of keys.daemons.reverse()) {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((r) => child.once('exit', r))
      child.kill()
      await exited
    }
  }
  keys.daemons = []
}

// One day's MCP shell, spawned as an agent's harness spawns it, and the
// device it names, the key the keystore keeps for the agent.
interface Mcp {
  child: ChildProcess
  device: string
  // Its answer's JSON, or the text of a failure that is none.
  call(args: Record<string, unknown>): Promise<{ isError?: boolean; out: { status: number; text?: string; done?: { op: string; state: string; reason?: string; entry?: number } } }>
}
const running: ChildProcess[] = []

async function mcp(): Promise<Mcp> {
  const entry = new URL('../../mcp/src/main.ts', import.meta.url).pathname
  const child = spawn(process.execPath, [entry, '--server', proxied, '--agent', scribe], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: keys.bus } })
  running.push(child)
  const waiting = new Map<number, (a: any) => void>()
  createInterface({ input: child.stdout! }).on('line', (line) => {
    const a = JSON.parse(line) as { id: number }
    waiting.get(a.id)?.(a)
    waiting.delete(a.id)
  })
  const device = await new Promise<string>((resolve, reject) => {
    let said = ''
    child.stderr!.on('data', (c) => {
      said += c
      const m = said.match(/^cella mcp: scribe@lanterne\.example signs with device ([0-9a-f]{64})$/m)
      if (m) {
        resolve(m[1]!)
      }
    })
    child.once('exit', (code) => reject(new Error(`cella mcp exited ${code}: ${said}`)))
  })
  let n = 0
  const request = (method: string, params: unknown) =>
    new Promise<any>((resolve) => {
      const id = ++n
      waiting.set(id, resolve)
      child.stdin!.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
    })
  const init = await request('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'e2e', version: '1' } })
  assert.equal(init.result.serverInfo.name, 'cella')
  return {
    child,
    device,
    call: async (args) => {
      const a = await request('tools/call', { name: 'call', arguments: args })
      assert.ok(a.result, JSON.stringify(a))
      const text = String(a.result.content[0].text)
      return { isError: a.result.isError, out: text.startsWith('{') ? JSON.parse(text) : { status: 0, text } }
    },
  }
}

async function stop(c: ChildProcess) {
  if (c.exitCode === null && c.signalCode === null) {
    const exited = new Promise((r) => c.once('exit', r))
    c.stdin!.end()
    await exited
  }
}

// The agent's own profile, the write it makes each day.
const profile = (m: Mcp, name: string) => m.call({ feat: 'person', verb: 'profile', form: 'people.profile', items: [{ id: scribe, fields: { name } }] })

const settled = (r: Awaited<ReturnType<typeof profile>>) => {
  assert.equal(r.isError, undefined, JSON.stringify(r.out))
  assert.deepEqual([r.out.done?.op, r.out.done?.state], ['person:person:profile', 'settled'], r.out.done?.reason)
}

const renewals = async () => (await one<{ n: number }>(`SELECT count(*)::int AS n FROM cella.log WHERE op = 'circle-person:mandate:renew' AND actor = $1`, [scribe])).n

before(async () => {
  await su.connect()
  await listen()
  await keystore()
})

after(async () => {
  await Promise.all(running.map(stop))
  await shell.stop()
  await new Promise((r) => proxy.close(r))
  await unkeep()
  await rm(keys.dir, { recursive: true, force: true })
  await su.end()
})

// The device the first day's shell named, which Thomas enrols.
let device = ''

test('Thomas brings the agent in and enrols the device the shell names; with no mandate the agent’s write is refused, and granted one, it settles, signed by that device', async () => {
  await shell.start(D[0]!)
  const before0 = await head()
  const added = await shell.api('circle-person', 'add', { items: [{ fields: { address: scribe, name: 'Scribe' } }] }, thomas)
  assert.equal(added.done.state, 'settled', added.done.reason)
  const addition = (await since(before0)).find((e) => e.op === 'circle-person:agent:add')
  assert.equal(addition?.actor, thomas, 'brought in by his own write, through the notary')
  assert.deepEqual(
    await one(`SELECT kind, circle_person.operator_of(address) AS operator FROM person.person WHERE address = $1`, [scribe]),
    { kind: 'agent', operator: `person:${thomas}` },
    'an agent, Thomas its operator',
  )
  const m = await mcp()
  device = m.device
  const enrolled = await shell.api('circle-person', 'enrol', { items: [{ id: scribe, fields: { key: m.device, alg: 'ed25519', label: 'cella mcp' } }] }, thomas)
  assert.equal(enrolled.done.state, 'settled', enrolled.done.reason)
  const enrolment = (await since(before0)).find((e) => e.op === 'circle-person:device:enrol')
  assert.equal(enrolment?.actor, thomas, 'enrolled by its operator’s write, through the notary')
  assert.deepEqual(
    await one(`SELECT address, enrolled_by FROM person.device WHERE key = decode($1, 'hex')`, [m.device]),
    { address: scribe, enrolled_by: null },
    'under the agent’s address',
  )
  const refused = await profile(m, 'Scribe of the minutes')
  assert.equal(refused.isError, true)
  assert.match(refused.out.done?.reason ?? '', /no agent.s mandate in force/)
  const granted = await shell.api('circle-person', 'grant', { items: [{ id: scribe, fields: { term: '1' } }] }, thomas)
  assert.equal(granted.done.state, 'settled', granted.done.reason)
  const before = await head()
  const done = await profile(m, 'Scribe of the minutes')
  settled(done)
  const written = (await since(before)).find((e) => e.op === 'person:person:profile')
  assert.ok(written, 'its entry is logged')
  assert.deepEqual([written.actor, written.device], [scribe, m.device], 'as the agent, its receipt naming the shell’s device')
  await stop(m.child)
})

test('the next day, the machine restarted, a fresh shell signs with the key the keystore kept, and renews the mandate silently before the write', async () => {
  await unkeep()
  await keystore()
  await shell.start(D[1]!)
  const m = await mcp()
  assert.equal(m.device, device, 'the same key, enrolled once')
  const before = await head()
  settled(await profile(m, 'Scribe, renewed'))
  const entries = await since(before)
  const renew = entries.findIndex((e) => e.op === 'circle-person:mandate:renew')
  const write = entries.findIndex((e) => e.op === 'person:person:profile')
  assert.ok(renew >= 0 && renew < write, `the renewal precedes the write: ${JSON.stringify(entries)}`)
  assert.deepEqual([entries[renew]!.actor, entries[renew]!.device], [scribe, m.device], 'renewed by the agent itself, no person signing in')
  await stop(m.child)
})

test('two days on, with no renewal between, the mandate has ended: nothing renews and the write is refused', async () => {
  await shell.start(D[3]!)
  const m = await mcp()
  assert.equal(m.device, device)
  const renewed = await renewals()
  const refused = await profile(m, 'Scribe, lapsed')
  assert.equal(refused.isError, true)
  assert.match(refused.out.done?.reason ?? '', /no agent.s mandate in force: it ended on 2026-10-29, unrenewed/)
  assert.equal(await renewals(), renewed, 'no renewal settles')
  const granted = await shell.api('circle-person', 'grant', { items: [{ id: scribe, fields: { term: '1' } }] }, thomas)
  assert.equal(granted.done.state, 'settled', granted.done.reason)
  settled(await profile(m, 'Scribe, granted again'))
  const revoked = await shell.api('circle-person', 'revoke', { items: [{ id: scribe, fields: {} }] }, thomas)
  assert.equal(revoked.done.state, 'settled', revoked.done.reason)
  const after = await profile(m, 'Scribe, revoked')
  assert.equal(after.isError, true)
  assert.match(after.out.done?.reason ?? '', /no agent.s mandate in force: its operator revoked it on 2026-10-29/)
  await stop(m.child)
})

test('Thomas revokes the agent’s device, and the shell’s next write is refused, its mandate in force or not', async () => {
  const m = await mcp()
  assert.equal(m.device, device)
  const granted = await shell.api('circle-person', 'grant', { items: [{ id: scribe, fields: { term: '1' } }] }, thomas)
  assert.equal(granted.done.state, 'settled', granted.done.reason)
  const unenrolled = await shell.api('circle-person', 'unenrol', { items: [{ id: scribe, fields: { key: device } }] }, thomas)
  assert.equal(unenrolled.done.state, 'settled', unenrolled.done.reason)
  const before = await head()
  const refused = await profile(m, 'Scribe, unenrolled')
  assert.equal(refused.isError, true, JSON.stringify(refused.out))
  assert.match(refused.out.text ?? '', /could not sign in: this device is not a current device of scribe@lanterne\.example/, 'its revoked key opens no session')
  assert.deepEqual((await since(before)).filter((e) => e.actor === scribe), [], 'nothing the agent signs settles')
  assert.equal((await one<{ revoked: string }>(`SELECT to_char(revoked, 'YYYY-MM-DD') AS revoked FROM person.device WHERE key = decode($1, 'hex')`, [device])).revoked, D[3])
  await stop(m.child)
})

test('no body the shell sent holds a key but its device’s public half', async () => {
  const devices = new Set((await all<{ key: string }>(`SELECT encode(key, 'hex') AS key FROM person.device WHERE address = $1`, [scribe])).map((d) => d.key))
  assert.deepEqual([...devices], [device], 'the agent has the one device its operator enrolled')
  const sent = recorded.filter((r) => r.body)
  assert.ok(sent.some((r) => r.path === '/session') && sent.some((r) => r.path === '/api/circle-person/renew'), 'its sign-ins and its renewal among them')
  for (const r of sent) {
    assert.doesNotMatch(r.body, /302e020100300506032b6570|PRIVATE KEY|"d":|pkcs8/i, `${r.path} sends no private key in any encoding`)
    const o = JSON.parse(r.body) as Record<string, unknown>
    if (r.path === '/session') {
      assert.deepEqual(Object.keys(o).sort(), ['actor', 'challenge', 'device', 'sig'])
      assert.ok(devices.has(String(o.device)))
    } else if ('run' in o) {
      const p = o.proof as Record<string, string>
      assert.deepEqual(Object.keys(p).sort(), ['device', 'nonce', 'salt', 'sig'])
      assert.ok(devices.has(p.device!), 'the proof names an enrolled device, its public key')
    } else {
      assert.deepEqual(Object.keys(o).filter((k) => !['items', 'form'].includes(k)), [], `${r.path} posts its items alone`)
    }
  }
})
