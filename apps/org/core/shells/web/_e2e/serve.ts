// The built shell as a scenario drives it, outside dev mode as a scope's
// server runs: started on a day of the notary's choosing, its pages
// fetched and its writes posted as the page's script posts them,
// signed in as a member and signing each write as their browser does,
// with their TEST-ONLY fixture device, which the test holds as a browser
// holds its key.

import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import type pg from 'pg'
import { parse, stringify } from 'devalue'
import { bound } from '@cella/org-ui/models'
import { fixture, open, signer, type Device, type Json } from '@cella/org-sign'

// The shell stands where `cella demo serve`'s front would, so every request
// names one browser (`x-cella-browser`), as the front's hash of a visitor's
// cookie does; a visitor's copy is a room, which leases its members only to
// a browser it can tell apart.
const fetch: typeof globalThis.fetch = (input, init = {}) =>
  globalThis.fetch(input, { ...init, headers: { 'x-cella-browser': 'e2e-shell', ...(init.headers as Record<string, string> | undefined) } })

const entry = new URL('../build/index.js', import.meta.url).pathname
// The TEST-ONLY crash point a scenario may load into the server.
const crash = new URL('./crash.ts', import.meta.url).href
// The TEST-ONLY clock a scenario may load into the server.
const clock = new URL('./clock.ts', import.meta.url).href

export interface Done {
  op: string
  state: string
  entry?: number
  reason?: string
  forgone?: boolean
  then: Done[]
  spent?: string[]
}

// What a plural call did, as the server answers it: each item that
// applied by its place, each refused one by its place with its reason and
// fix, and the entry that logged the call.
export interface Answered {
  applied: number[]
  refused: { item: number; reason: string; fix: string | null }[]
  entry: number | null
}

// What the server asks a device to sign.
export interface Ask {
  run: string
  op: string
  request: Json
  scope: string
  actor: string
  device: string
}

const free = () =>
  new Promise<number>((resolve) => {
    const s = createServer()
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port
      s.close(() => resolve(port))
    })
  })

export class Shell {
  #server: ChildProcess | undefined
  #base = ''
  // Each member's session, by their address: the cookie their fixture
  // device's sign-in opened, and the device that signs their writes.
  #sessions = new Map<string, { cookie: string; device: Device }>()
  su: pg.Client
  // The signatures the last post asked its device for.
  signed = 0

  constructor(su: pg.Client) {
    this.su = su
  }

  get base() {
    return this.#base
  }

  // Starts the built server outside dev mode, as a scope's server runs,
  // after setting the notary's date for the app role, which each new
  // connection picks up; `env` adds to its environment, such as a
  // `DATABASE_URL` logging in as another role; `crashing`, an op, loads
  // the crash point, which kills the server once the notary answers that
  // op's entry; `CELLA_E2E_CLOCK` in `env` loads the clock, which stands
  // still until `later` moves it. Sessions end with the server.
  async start(date: string, env: NodeJS.ProcessEnv = {}, crashing?: string) {
    await this.stop()
    await this.su.query(`ALTER ROLE cella_app IN DATABASE ${this.su.escapeIdentifier(this.su.database ?? '')} SET cella.clock = '${date}'`)
    const port = await free()
    this.#base = `http://127.0.0.1:${port}`
    const run: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: '127.0.0.1', PROTOCOL_HEADER: 'x-forwarded-proto', CELLA_DUE: '0' }
    delete run.DATABASE_URL
    delete run.CELLA_DEV
    delete run.CELLA_SESSION_KEY_FILE
    delete run.CELLA_E2E_CRASH
    delete run.CELLA_E2E_CLOCK
    const args = [...(env.CELLA_E2E_CLOCK ? ['--import', clock] : []), ...(crashing ? ['--import', crash] : []), entry]
    this.#server = spawn(process.execPath, args, { env: { ...run, ...env, ...(crashing ? { CELLA_E2E_CRASH: crashing } : {}) }, stdio: ['ignore', 'pipe', 'inherit'] })
    for (let i = 0; i < 100; i++) {
      try {
        await fetch(`${this.#base}/sign-in`)
        return
      } catch {
        await new Promise((r) => setTimeout(r, 100))
      }
    }
    throw new Error('the shell did not start')
  }

  // Moves the clock of a server started with `CELLA_E2E_CLOCK` on by
  // `seconds`, answered once it has moved, so every request after it
  // finds that much time passed and none before it does.
  async later(seconds: number) {
    const moved = await globalThis.fetch(`${this.#base}/_e2e/clock?by=${seconds}`, { method: 'POST' })
    assert.equal(moved.status, 204, 'the server runs the TEST-ONLY clock')
  }

  // Reaches a server another process runs, as a host's unit does, at
  // `base`: its pages and writes as `start`'s, its process left alone.
  attach(base: string) {
    this.#server = undefined
    this.#sessions.clear()
    this.#base = base
  }

  async stop() {
    const server = this.#server
    // A server that killed itself has exited already.
    if (server && server.exitCode === null && server.signalCode === null) {
      const exited = new Promise((r) => server.once('exit', r))
      server.kill('SIGKILL')
      await exited
    }
    this.#server = undefined
    this.#sessions.clear()
  }

  // The member's fixture device in force, its TEST-ONLY key derived as
  // the seed derived it: what their browser would keep.
  async device(actor: string): Promise<Device> {
    const { rows } = await this.su.query<{ key: string; label: string }>(
      `SELECT encode(key, 'hex') AS key, label FROM person.device WHERE address = $1 AND revoked IS NULL ORDER BY enrolled`,
      [actor],
    )
    for (const r of rows) {
      const d = await fixture(actor, r.label)
      if (d.key === r.key) {
        return d
      }
    }
    throw new Error(`${actor} holds no fixture device in force`)
  }

  // Signs in as `actor` on `device`, their fixture device unless named,
  // as the sign-in page does: the server's challenge signed by the
  // device. Returns the session's cookie, or the server's refusal.
  async signIn(actor: string, device?: Device): Promise<string> {
    const d = device ?? (await this.device(actor))
    const { challenge, scope } = (await (await fetch(`${this.#base}/session`)).json()) as { challenge: string; scope: string }
    const sig = await open(scope, actor, d, challenge)
    const res = await fetch(`${this.#base}/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-proto': 'http' },
      body: JSON.stringify({ actor, device: d.key, challenge, sig }),
    })
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]
    if (!res.ok || !cookie) {
      throw new Error(`${actor} could not sign in: ${((await res.json()) as { reason?: string }).reason}`)
    }
    this.#sessions.set(actor, { cookie, device: d })
    return cookie
  }

  async #session(actor: string) {
    if (!this.#sessions.has(actor)) {
      await this.signIn(actor)
    }
    return this.#sessions.get(actor) as { cookie: string; device: Device }
  }

  // A page as `actor` sees it, signed in; with no one, as a browser
  // with no session reaches it.
  async page(path: string, actor?: string) {
    const headers: Record<string, string> = { accept: 'text/html' }
    if (actor) {
      headers.cookie = (await this.#session(actor)).cookie
    }
    // With no one signed in, the redirect to the sign-in is what is read.
    const res = await fetch(`${this.#base}${path}`, { headers, redirect: actor ? 'follow' : 'manual' })
    return { status: res.status, type: res.headers.get('content-type'), location: res.headers.get('location'), text: await res.text() }
  }

  // What a path answers as JSON, as a page's script asks it once the page
  // is in the browser, signed in as `actor`.
  async json(path: string, actor: string): Promise<unknown> {
    const res = await fetch(`${this.#base}${path}`, { headers: { accept: 'application/json', cookie: (await this.#session(actor)).cookie } })
    assert.ok(res.ok, `${path}: ${res.status}`)
    return res.json()
  }

  // Posts a page's named action as a form does, signed in as `actor`, and
  // signs what the server asks with their device, as the browser does; a
  // field a form repeats, as a grid's rows, is given as pairs.
  async act(path: string, action: string, fields: Record<string, string | string[]> | [string, string][], actor: string): Promise<Done> {
    const body = new URLSearchParams()
    for (const [k, v] of Array.isArray(fields) ? fields : Object.entries(fields)) {
      for (const x of [v].flat()) {
        body.append(k, x)
      }
    }
    return this.#post(path, action, body, actor)
  }

  // Posts a page's named action with files, as a form holding a file input
  // posts it.
  async upload(
    path: string,
    action: string,
    fields: Record<string, string>,
    files: Record<string, { name: string; type: string; bytes: Uint8Array }>,
    actor: string,
  ): Promise<Done> {
    const body = new FormData()
    for (const [k, v] of Object.entries(fields)) {
      body.append(k, v)
    }
    for (const [k, f] of Object.entries(files)) {
      body.append(k, new Blob([f.bytes as Uint8Array<ArrayBuffer>], { type: f.type }), f.name)
    }
    return this.#post(path, action, body, actor)
  }

  // A post and its relay: while the server asks for a signature, the
  // device signs and the proof goes back to the run it answers.
  async #post(path: string, action: string, body: URLSearchParams | FormData, actor: string): Promise<Done> {
    const s = await this.#session(actor)
    this.signed = 0
    let result = await this.post(path, action, body, s.cookie)
    while (result.sign) {
      const ask = result.sign
      this.signed++
      assert.equal(ask.device, s.device.key, 'the server asks the signed-in device to sign')
      const proof = await signer(ask.scope, ask.actor, s.device)(ask.op, ask.request)
      result = await this.post(path, action, new URLSearchParams({ 'cella-run': ask.run, 'cella-proof': JSON.stringify(proof) }), s.cookie)
    }
    assert.ok(result.done, `${path} ${action}: ${JSON.stringify(result)}`)
    return result.done
  }

  // One post of a page's write as its script posts it, with a session's
  // cookie or none: its fields to the route's `write` form, bound to it
  // by name, or a proof, `cella-run` and `cella-proof`, by `prove`, an
  // invitation's link's by its `accept`; what the server answered, a
  // signature it asks for or the write's outcome, and the status it says.
  async post(path: string, action: string, body: URLSearchParams | FormData, cookie?: string): Promise<{ sign?: Ask; done?: Done; status: number }> {
    const [first, second] = path.split('/').filter(Boolean).map(decodeURIComponent)
    const run = body.get('cella-run')
    const headers = { origin: this.#base, 'x-forwarded-proto': 'http', ...(cookie ? { cookie } : {}) }
    let res: Response
    if (first === 'join') {
      const given = run
        ? { secret: second, key: '', label: '', run, proof: String(body.get('cella-proof') ?? '') }
        : { secret: second, key: String(body.get('key') ?? ''), label: String(body.get('label') ?? ''), run: '', proof: '' }
      res = await this.#command('session', 'accept', given, headers)
    } else if (typeof run === 'string') {
      res = await this.#command('session', 'prove', { run, proof: String(body.get('cella-proof') ?? '') }, headers)
    } else {
      const [family, at] = first === 'settings' ? ['settings', { settings: second }] : ['collection', second ? { collection: first, id: second } : { collection: first }]
      const form = `${remote(family!)}/write`
      const posted = new FormData()
      for (const [k, v] of body) {
        posted.append(bound(k, form), v)
      }
      const key = encodeURIComponent(JSON.stringify(JSON.stringify({ at, write: action, n: 'e2e' })))
      res = await fetch(`${this.#base}/_app/remote/${form}/${key}`, { method: 'POST', body: posted, headers })
    }
    if (res.status === 401) {
      return { status: 401 }
    }
    const out = (await res.json()) as { type: string; data?: string; error?: { message: string } }
    if (out.type !== 'result' || !out.data) {
      return { status: res.status, done: { op: 'none:none:none', state: 'failed', reason: out.error?.message ?? res.statusText, then: [] } }
    }
    const answer = parse(out.data)._ as { result?: unknown } & { sign?: Ask; done?: Done; status?: number }
    const a = (first === 'join' || typeof run === 'string' ? answer : answer.result) as { sign?: Ask; done?: Done; status?: number }
    return { ...a, status: a.status ?? res.status }
  }

  // One post to `POST /api/<feat>/<verb>`, its body as JSON, signed in as
  // `actor`, `headers` beside the session's, as an `Idempotency-Key`:
  // what it answered and its status, nothing signed.
  async posted(feat: string, verb: string, body: object, actor: string, headers: Record<string, string> = {}): Promise<{ status: number; sign?: Ask; done?: Done; called?: Answered }> {
    const s = await this.#session(actor)
    const res = await fetch(`${this.#base}/api/${feat}/${verb}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: s.cookie, ...headers },
      body: JSON.stringify(body),
    })
    return { status: res.status, ...((await res.json()) as { sign?: Ask; done?: Done; called?: Answered }) }
  }

  // The proof `actor`'s device signs for what a post asked of it.
  async prove(ask: Ask, actor: string) {
    const s = await this.#session(actor)
    return signer(ask.scope, ask.actor, s.device)(ask.op, ask.request)
  }

  // A command over HTTP, as a client with no page posts it: its body as
  // JSON to `POST /api/<feat>/<verb>`, signed in as `actor`, and each
  // signature the server asks for signed by their device and posted back
  // to the same address. The outcome, the status it came with, and the
  // status of each answer that asked for a signature; a plural call's
  // `called` beside them.
  async api(feat: string, verb: string, body: object, actor: string): Promise<{ done: Done; called?: Answered; status: number; asked: number[] }> {
    const s = await this.#session(actor)
    const asked: number[] = []
    let result = await this.posted(feat, verb, body, actor)
    while (result.sign) {
      const ask = result.sign
      asked.push(result.status)
      assert.equal(ask.device, s.device.key, 'the server asks the signed-in device to sign')
      result = await this.posted(feat, verb, { run: ask.run, proof: await this.prove(ask, actor) }, actor)
    }
    assert.ok(result.done, `${feat}/${verb}: ${JSON.stringify(result)}`)
    return { done: result.done, called: result.called, status: result.status, asked }
  }

  // A write a page's script posts by its collection's `send`, signed in
  // as `actor`, its argument as the page gives it, its fields or a plural
  // command's items, each signature the server asks for signed by their
  // device and proved by `prove`. The outcome, a plural call's `called`,
  // and the status.
  async send(arg: object, actor: string): Promise<{ done: Done; called?: Answered; status: number }> {
    const s = await this.#session(actor)
    const headers = { origin: this.#base, 'x-forwarded-proto': 'http', cookie: s.cookie }
    const read = async (res: Response) => {
      const out = (await res.json()) as { type: string; data?: string; error?: { message: string } }
      assert.ok(out.type === 'result' && out.data, JSON.stringify(out))
      const a = parse(out.data)._ as { sign?: Ask; done?: Done; called?: Answered; status?: number }
      return { ...a, status: a.status ?? res.status }
    }
    let result = await read(await this.#command('collection', 'send', arg, headers))
    while (result.sign) {
      const ask = result.sign
      const proof = await signer(ask.scope, ask.actor, s.device)(ask.op, ask.request)
      result = await read(await this.#command('session', 'prove', { run: ask.run, proof: JSON.stringify(proof) }, headers))
    }
    assert.ok(result.done, JSON.stringify(result))
    return { done: result.done, called: result.called, status: result.status }
  }

  // A command of the shell's, its argument as SvelteKit's client sends it.
  #command(family: string, name: string, arg: unknown, headers: Record<string, string>) {
    return fetch(`${this.#base}/_app/remote/${remote(family)}/${name}`, {
      method: 'POST',
      body: JSON.stringify({ payload: Buffer.from(stringify(arg)).toString('base64url'), refreshes: [] }),
      headers: { ...headers, 'content-type': 'application/json' },
    })
  }
}

// A remote module's id, as SvelteKit names it: the djb2 hash of its path
// from the shell's root, in base 36. SvelteKit is pinned, so this holds.
function remote(family: string): string {
  const file = `src/lib/remote/${family}.remote.ts`
  let h = 5381
  for (let i = file.length; i; ) {
    h = (h * 33) ^ file.charCodeAt(--i)
  }
  return (h >>> 0).toString(36)
}
