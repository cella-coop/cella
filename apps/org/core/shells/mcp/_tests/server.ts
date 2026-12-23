// TEST-ONLY. A coop's server as the MCP shell meets it, faked over HTTP:
// a challenge and a session opened by its signature, the description of
// two calls, the agent's mandates as a test sets them, and each command
// answered 202 with what to sign until its proof, checked, settles it.
// Every request is recorded, its body as sent.

import { createServer, type IncomingMessage, type Server } from 'node:http'
import { digest, message, opening, verify, type Json } from '@cella/org-sign'

export const SCOPE = 'lanterne.example'

export interface Recorded {
  method: string
  path: string
  cookie: string
  body: string
}

export interface Fake {
  base: string
  recorded: Recorded[]
  // The agent's mandate rows the query answers.
  mandates: Record<string, unknown>[]
  // Each proof the server checked, by the op it settled.
  proved: { op: string; ok: boolean }[]
  // The device each session was opened by.
  opened: string[]
  // Whether the next write's first answer is a 401, as an ended session's.
  expire: boolean
  close(): Promise<void>
}

const read = (req: IncomingMessage) =>
  new Promise<string>((resolve) => {
    let s = ''
    req.on('data', (c) => (s += c))
    req.on('end', () => resolve(s))
  })

export async function fake(): Promise<Fake> {
  const sessions = new Map<string, { actor: string; device: string }>()
  const challenges = new Set<string>()
  const runs = new Map<string, { op: string; request: Json; actor: string; device: string }>()
  let n = 0
  const f: Fake = {
    base: '',
    recorded: [],
    mandates: [],
    proved: [],
    opened: [],
    expire: false,
    close: () =>
      new Promise((r) => {
        server.close(() => r())
        server.closeAllConnections()
      }),
  }
  const server: Server = createServer(async (req, res) => {
    const body = await read(req)
    const url = new URL(req.url ?? '/', 'http://x')
    const cookie = String(req.headers.cookie ?? '')
    f.recorded.push({ method: req.method ?? '', path: url.pathname + url.search, cookie, body })
    const send = (status: number, v: unknown, headers: Record<string, string | string[]> = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers })
      res.end(JSON.stringify(v))
    }
    const who = sessions.get(cookie.match(/cella-session=([^;]+)/)?.[1] ?? '')
    if (url.pathname === '/session' && req.method === 'GET') {
      const challenge = `challenge-${++n}`
      challenges.add(challenge)
      return send(200, { challenge, scope: SCOPE })
    }
    if (url.pathname === '/session' && req.method === 'POST') {
      const o = JSON.parse(body) as { actor: string; device: string; challenge: string; sig: string }
      if (!challenges.delete(o.challenge) || !(await verify(o.device, opening({ scope: SCOPE, actor: o.actor, device: o.device, challenge: o.challenge }), o.sig, 'ed25519'))) {
        return send(403, { reason: 'the signature does not answer the challenge' })
      }
      const id = `s${++n}`
      sessions.set(id, { actor: o.actor, device: o.device })
      f.opened.push(o.device)
      return send(200, { actor: o.actor }, { 'set-cookie': [`cella-session=${id}; Path=/; HttpOnly`, 'cella-lens=; Path=/; Max-Age=0'] })
    }
    if (!who) {
      return send(401, { reason: 'sign in first' })
    }
    if (url.pathname === '/api/openapi.json') {
      return send(200, {
        openapi: '3.1.1',
        paths: {
          '/api/person/profile': {
            post: {
              summary: 'the command person:person:profile',
              requestBody: { content: { 'application/json': { schema: { oneOf: [{ properties: { fields: {}, form: { enum: ['account.profile', 'people.profile'] } } }, { properties: { items: {}, form: { enum: ['account.profile', 'people.profile'] } } }] } } } },
            },
          },
          '/api/expense/capture': {
            post: {
              summary: 'the command expense:expense:capture',
              requestBody: {
                content: {
                  'application/json': {
                    schema: {
                      oneOf: [
                        {
                          properties: {
                            fields: {
                              properties: { day: { 'x-cella-kind': 'date' }, category: { 'x-cella-kind': 'text', enum: ['travel', 'food'] }, vat: { 'x-cella-kind': 'money' } },
                              required: ['day', 'category'],
                              additionalProperties: false,
                            },
                          },
                        },
                      ],
                    },
                  },
                },
              },
            },
          },
          '/api/circle-person/mandates': { get: { operationId: 'ask_circle_person_mandates', parameters: [{ name: 'agent', required: true }] } },
          '/api/tasks': { get: { operationId: 'list_tasks' } },
        },
      })
    }
    if (url.pathname === '/api/circle-person/mandates' && req.method === 'GET') {
      return send(200, f.mandates.filter((m) => m.agent === url.searchParams.get('agent')))
    }
    const [, api, feat, verb] = url.pathname.split('/')
    if (api === 'api' && feat && verb && req.method === 'POST') {
      if (f.expire) {
        f.expire = false
        sessions.clear()
        return send(401, { done: { op: 'none:none:none', state: 'failed', reason: 'sign in first', then: [] } })
      }
      const o = JSON.parse(body) as { run?: string; proof?: { device: string; salt: string; nonce: string; sig: string } }
      const op = `${feat}:${feat === 'circle-person' ? 'mandate' : feat}:${verb}`
      if (o.run && o.proof) {
        const asked = runs.get(o.run)
        if (!asked) {
          return send(400, { done: { op, state: 'failed', reason: 'no such run', then: [] } })
        }
        runs.delete(o.run)
        const text = message({ scope: SCOPE, op: asked.op, actor: asked.actor, device: o.proof.device, request: await digest(asked.request, o.proof.salt), nonce: o.proof.nonce })
        const ok = o.proof.device === asked.device && (await verify(o.proof.device, text, o.proof.sig, 'ed25519'))
        f.proved.push({ op: asked.op, ok })
        return ok ? send(200, { done: { op: asked.op, state: 'settled', entry: ++n, then: [] } }) : send(422, { done: { op: asked.op, state: 'refused', reason: 'the signature does not verify', then: [] } })
      }
      if (verb === 'forget') {
        return send(422, { done: { op, state: 'refused', reason: 'no agent’s mandate in force names this op', then: [] } })
      }
      const run = `run-${++n}`
      runs.set(run, { op, request: JSON.parse(body) as Json, actor: who.actor, device: who.device })
      return send(202, { sign: { run, op, request: JSON.parse(body), scope: SCOPE, actor: who.actor, device: who.device } })
    }
    return send(404, { reason: 'not here' })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  f.base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  return f
}
