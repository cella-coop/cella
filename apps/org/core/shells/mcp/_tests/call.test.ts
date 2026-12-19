// The MCP shell's writes against a faked coop's server: `call` posts the
// command, signs what the 202 asks with the agent's key and posts the
// proof back, and answers the outcome; a session the server ended is
// opened again. Every body it sends holds the public key, the challenge,
// what was asked and the signatures alone, never the private key. Before
// a write it renews the agent's mandate where it is in force and ends the
// next day, and not where it ends later or has lapsed. Run by `cella test
// slice mcp`.

import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { client, type Client } from './client.ts'
import { secrets, type Secrets } from './secrets.ts'
import { fake, type Fake } from './server.ts'

const scribe = 'scribe@lanterne.example'
let server: Fake
let c: Client
let keys: Secrets

before(async () => {
  server = await fake()
  keys = await secrets()
  c = await client(server.base, scribe, keys.env.DBUS_SESSION_BUS_ADDRESS)
})

after(async () => {
  await c?.stop()
  await keys?.stop()
  await server?.close()
})

beforeEach(() => {
  server.recorded.length = 0
  server.proved.length = 0
  server.mandates = []
})

const profile = (name: string) => c.request('tools/call', { name: 'call', arguments: { feat: 'person', verb: 'profile', form: 'people.profile', items: [{ id: scribe, fields: { name } }] } })

const posts = () => server.recorded.filter((r) => r.method === 'POST' && r.path.startsWith('/api/'))

// Every key a body holds, at any depth, and every text value.
function walk(v: unknown, keys: Set<string>, texts: string[]) {
  if (Array.isArray(v)) {
    v.forEach((x) => walk(x, keys, texts))
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      keys.add(k)
      walk(x, keys, texts)
    }
  } else if (typeof v === 'string') {
    texts.push(v)
  }
}

test('call posts the command, signs what the server asks and posts the proof, and answers the outcome', async () => {
  const { result } = await profile('Scribe')
  assert.equal(result.isError, undefined, result.content[0].text)
  const out = JSON.parse(result.content[0].text)
  assert.deepEqual([out.status, out.done.op, out.done.state], [200, 'person:person:profile', 'settled'])
  const [first, proof, ...rest] = posts()
  assert.deepEqual(rest, [], 'one post and its proof, no renewal with no mandate')
  assert.deepEqual(JSON.parse(first!.body), { items: [{ id: scribe, fields: { name: 'Scribe' } }], form: 'people.profile' })
  const proved = JSON.parse(proof!.body) as { run: string; proof: Record<string, string> }
  assert.deepEqual(Object.keys(proved.proof).sort(), ['device', 'nonce', 'salt', 'sig'])
  assert.equal(proved.proof.device, c.device, 'the proof names the agent’s device')
  assert.deepEqual(server.proved, [{ op: 'person:person:profile', ok: true }], 'and its signature verifies against it')
})

test('a refused write is an error result with its reason; a session the server ended is opened again', async () => {
  server.expire = true
  const before = server.opened.length
  const { result } = await profile('Scribe again')
  assert.equal(result.isError, undefined, result.content[0].text)
  assert.equal(server.opened.length, before + 1, 'it signed in again, by its own device')
  assert.equal(server.opened.at(-1), c.device)
  const refused = await c.request('tools/call', { name: 'call', arguments: { feat: 'person', verb: 'forget', id: scribe } })
  assert.equal(refused.result.isError, true)
  const out = JSON.parse(refused.result.content[0].text)
  assert.deepEqual([out.status, out.done.state], [422, 'refused'])
  assert.match(out.done.reason, /no agent’s mandate in force/)
  const bad = await c.request('tools/call', { name: 'call', arguments: { feat: 'person', verb: 'profile', items: [], fields: {} } })
  assert.equal(bad.result.isError, true)
  assert.match(bad.result.content[0].text, /items is a list of at least one item/)
})

test('no body it sends holds private key material: only the public key, the challenge, what was asked and signatures', async () => {
  server.expire = true
  server.mandates = [{ agent: scribe, scope: null, term: 1, until: '2026-12-18', revoked: null, today: '2026-12-17' }]
  await profile('Scribe the third')
  const sent = server.recorded.filter((r) => r.body)
  assert.ok(sent.some((r) => r.path === '/session'), 'a sign-in among them')
  assert.ok(sent.some((r) => r.path === '/api/circle-person/renew'), 'a renewal among them')
  const allowed = new Set(['actor', 'device', 'challenge', 'sig', 'items', 'id', 'fields', 'name', 'form', 'run', 'proof', 'salt', 'nonce'])
  for (const r of sent) {
    const keys = new Set<string>()
    const texts: string[] = []
    walk(JSON.parse(r.body), keys, texts)
    assert.deepEqual([...keys].filter((k) => !allowed.has(k)), [], `${r.path} holds no other key`)
    for (const t of texts) {
      assert.ok(
        t === c.device || t === scribe || /^challenge-\d+$/.test(t) || /^run-\d+$/.test(t) || /^[0-9a-f]{128}$/.test(t) || /^[0-9a-f]{64}$/.test(t) || /^[0-9a-f]{32}$/.test(t) || /^(people\.profile|Scribe the third)$/.test(t),
        `${r.path} sends ${t}`,
      )
    }
    assert.doesNotMatch(r.body, /302e020100300506032b6570|PRIVATE KEY|"d":|"k":|pkcs8/i, `${r.path} sends no private key in any encoding`)
    for (const t of texts.filter((t) => /^[0-9a-f]{64}$/.test(t) && t !== c.device)) {
      // A 32-byte hex that is not the device is a salt, which is random and
      // signed over; it never repeats across the bodies.
      assert.equal(sent.filter((x) => x.body.includes(t)).length, 1, `${t} is a fresh salt`)
    }
  }
})

test('it renews the agent’s mandate first where it is in force and ends the next day', async () => {
  server.mandates = [{ agent: scribe, scope: null, term: 1, until: '2026-12-18', revoked: null, today: '2026-12-17' }]
  const { result } = await profile('Renewed')
  assert.equal(result.isError, undefined, result.content[0].text)
  assert.deepEqual(posts().filter((r) => !JSON.parse(r.body).run).map((r) => r.path), ['/api/circle-person/renew', '/api/person/profile'], 'the renewal precedes the write')
  assert.deepEqual(JSON.parse(posts()[0]!.body), { items: [{ id: scribe, fields: {} }] })
  assert.deepEqual(server.proved.map((p) => [p.op, p.ok]), [['circle-person:mandate:renew', true], ['person:person:profile', true]], 'both signed by the agent’s key')
})

test('it does not renew a mandate that ends later, one lapsed or one revoked', async () => {
  for (const mandate of [
    { until: '2026-12-19', revoked: null, today: '2026-12-17' },
    { until: '2026-12-17', revoked: null, today: '2026-12-17' },
    { until: '2026-12-16', revoked: null, today: '2026-12-17' },
    { until: '2026-12-18', revoked: '2026-12-17', today: '2026-12-17' },
  ]) {
    server.recorded.length = 0
    server.mandates = [{ agent: scribe, scope: null, term: 1, ...mandate }]
    await profile('Not renewed')
    assert.deepEqual(posts().filter((r) => !JSON.parse(r.body).run).map((r) => r.path), ['/api/person/profile'], `no renewal for ${JSON.stringify(mandate)}`)
    assert.ok(server.recorded.some((r) => r.path.startsWith('/api/circle-person/mandates?agent=scribe%40lanterne.example')), 'it read the mandate')
  }
})
