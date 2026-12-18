// The agent's session with its coop's server, as a client with no page
// holds one: opened by its key's answer to the server's challenge, its
// cookie kept and opened again where the server answers 401; each write
// posted to `POST /api/<feat>/<verb>` and every signature the server asks
// for made by the keystore and posted back, until the outcome comes.
// Before a write it reads the agent's mandate and renews it, signed by
// the same key, where it is in force and would end by the next day, so
// an agent its operator keeps granting never stops between grants. Where
// the mandate is not in force it renews nothing: only its operator's new
// grant restores it, and the notary refuses the write with its reason.
// The server names the agent's operator in each payload; this never does.

import { digest, hex, message, opening, type Json, type Proof } from '@cella/org-sign'
import type { Keystore } from './keystore.ts'

// What the server asks the device to sign, as its 202 says.
export interface Ask {
  run: string
  op: string
  request: Json
  scope: string
  actor: string
  device: string
}

// What a write answered: its status, the outcome and, for a plural call,
// what applied and what was refused.
export interface Written {
  status: number
  done?: { op: string; state: string; reason?: string; [k: string]: unknown }
  called?: { applied: number[]; refused: { item: number; reason: string; fix: string | null }[]; entry: number | null }
  reason?: string
}

// One of the agent's mandates as the query answers it, its dates
// `YYYY-MM-DD`: `until` the first day it no longer holds, `today` the
// server's verdict date.
export interface Mandate {
  agent: string
  scope: string | null
  term: number | string | null
  until: string
  revoked: string | null
  today: string
}

// The renew, which no renewal precedes.
export const RENEW = ['circle-person', 'renew'] as const

const day = (d: unknown) => (typeof d === 'string' ? d.slice(0, 10) : d instanceof Date ? d.toISOString().slice(0, 10) : '')

// The day after `d`, `YYYY-MM-DD`.
export function next(d: string): string {
  const t = new Date(`${d}T00:00:00Z`)
  t.setUTCDate(t.getUTCDate() + 1)
  return t.toISOString().slice(0, 10)
}

// Whether a mandate holds on its row's `today`.
export const inForce = (m: Mandate) => day(m.until) > day(m.today) && (m.revoked === null || day(m.revoked) > day(m.today))

// Whether the agent's mandates call for a renewal before its write: one
// is in force and the latest of those in force ends by the next day.
export function due(rows: Mandate[]): boolean {
  const held = rows.filter(inForce)
  if (!held.length) {
    return false
  }
  const last = held.map((m) => day(m.until)).sort().at(-1)!
  return last <= next(day(held[0]!.today))
}

export class Session {
  readonly base: string
  readonly agent: string
  #keys: Keystore
  #cookie = ''
  #scope = ''

  constructor(base: string, agent: string, keys: Keystore) {
    this.base = base.replace(/\/+$/, '')
    this.agent = agent
    this.#keys = keys
  }

  get device() {
    return this.#keys.device
  }

  // Opens a session: the server's challenge signed by the key.
  async open(): Promise<void> {
    const got = await fetch(`${this.base}/session`)
    if (!got.ok) {
      throw new Error(`the server gave no challenge: ${got.status}`)
    }
    const { challenge, scope } = (await got.json()) as { challenge: string; scope: string }
    const sig = await this.#keys.sign(opening({ scope, actor: this.agent, device: this.device, challenge }))
    const res = await fetch(`${this.base}/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ actor: this.agent, device: this.device, challenge, sig }),
    })
    const cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0]!.trim())
      .filter((c) => /^[^=]+=.+$/.test(c))
      .join('; ')
    if (!res.ok || !cookie) {
      const said = (await res.json().catch(() => ({}))) as { reason?: string }
      throw new Error(`${this.agent} could not sign in: ${said.reason ?? res.status}`)
    }
    this.#cookie = cookie
    this.#scope = scope
  }

  // A request under the session, opened first where none is, and opened
  // again once where the server answers 401.
  async request(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Response> {
    const send = () =>
      fetch(`${this.base}${path}`, {
        method,
        headers: { accept: 'application/json', cookie: this.#cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    if (!this.#cookie) {
      await this.open()
    }
    const res = await send()
    if (res.status !== 401) {
      return res
    }
    await this.open()
    return send()
  }

  // The proof the key signs for what the server asked, refused where it
  // asks another actor or device to sign.
  async prove(ask: Ask): Promise<Proof> {
    if (ask.actor !== this.agent || ask.device !== this.device || (this.#scope && ask.scope !== this.#scope)) {
      throw new Error(`the server asked ${ask.actor} on device ${ask.device} in ${ask.scope} to sign, and this is ${this.agent} on ${this.device}`)
    }
    const salt = hex(crypto.getRandomValues(new Uint8Array(32)))
    const nonce = hex(crypto.getRandomValues(new Uint8Array(16)))
    const text = message({ scope: ask.scope, op: ask.op, actor: ask.actor, device: this.device, request: await digest(ask.request, salt), nonce })
    return { device: this.device, salt, nonce, sig: await this.#keys.sign(text) }
  }

  // The agent's mandates, as the server reads them; none where it serves
  // no such query.
  async mandates(): Promise<Mandate[]> {
    const res = await this.request('GET', `/api/${RENEW[0]}/mandates?${new URLSearchParams({ agent: this.agent })}`)
    if (!res.ok) {
      return []
    }
    const rows = (await res.json()) as unknown
    return Array.isArray(rows) ? (rows as Mandate[]).filter((m) => m && m.agent === this.agent) : []
  }

  // Renews the agent's mandate where it is in force and ends by the next
  // day; what the renew answered, or nothing where none was due.
  async renewing(): Promise<Written | undefined> {
    if (!due(await this.mandates())) {
      return undefined
    }
    return this.#relay(RENEW[0], RENEW[1], { items: [{ id: this.agent, fields: {} }] })
  }

  // A command: the mandate renewed first where due, then its body posted
  // and each signature asked for made and posted back.
  async write(feat: string, verb: string, body: object): Promise<Written> {
    if (!(feat === RENEW[0] && verb === RENEW[1])) {
      await this.renewing()
    }
    return this.#relay(feat, verb, body)
  }

  async #relay(feat: string, verb: string, body: object): Promise<Written> {
    const path = `/api/${encodeURIComponent(feat)}/${encodeURIComponent(verb)}`
    let res = await this.request('POST', path, body)
    let out = (await res.json().catch(() => ({}))) as Written & { sign?: Ask }
    // A write signs once, a few times at most where its effects each ask;
    // a server that keeps asking is answered no further.
    for (let asked = 0; out.sign && asked < 16; asked++) {
      res = await this.request('POST', path, { run: out.sign.run, proof: await this.prove(out.sign) })
      out = (await res.json().catch(() => ({}))) as Written & { sign?: Ask }
    }
    if (out.sign) {
      return { status: res.status, reason: 'the server kept asking for signatures' }
    }
    return { status: res.status, ...(out.done ? { done: out.done } : {}), ...(out.called ? { called: out.called } : {}), ...(out.reason ? { reason: out.reason } : {}) }
  }
}
