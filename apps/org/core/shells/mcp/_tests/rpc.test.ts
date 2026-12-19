// The MCP shell's JSON-RPC loop over stdio, its entry spawned as an
// agent's harness spawns it against a faked coop's server: it says its
// device on stderr and nothing but JSON-RPC on stdout; answers
// `initialize` with the revision asked where it serves it, and its
// latest otherwise; lists its three tools; answers a request that came
// with no `initialize`, as revision 2026-07-28 sends one; refuses an
// unknown method and a line that is no JSON; and a tool's failure is a
// result marked `isError`, never a crash. Run by `cella test slice mcp`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { client, type Client } from './client.ts'
import { secrets, type Secrets } from './secrets.ts'
import { fake, type Fake } from './server.ts'

const scribe = 'scribe@lanterne.example'
let server: Fake
let keys: Secrets

before(async () => {
  server = await fake()
  keys = await secrets()
})

after(async () => {
  await keys?.stop()
  await server?.close()
})

const started: Client[] = []
const mcp = async () => {
  const c = await client(server.base, scribe, keys.env.DBUS_SESSION_BUS_ADDRESS)
  started.push(c)
  return c
}

after(async () => {
  await Promise.all(started.map((c) => c.stop()))
})

test('initialize answers the revision asked where it is served, and tools/list the three tools', async () => {
  const c = await mcp()
  for (const asked of ['2025-06-18', '2025-11-25', '2026-07-28']) {
    const { result } = await c.request('initialize', { protocolVersion: asked, capabilities: {}, clientInfo: { name: 'test', version: '1' } })
    assert.equal(result.protocolVersion, asked)
    assert.deepEqual(result.capabilities, { tools: {} })
    assert.equal(result.serverInfo.name, 'cella')
  }
  const { result } = await c.request('initialize', { protocolVersion: '2024-11-05', capabilities: {} })
  assert.equal(result.protocolVersion, '2026-07-28', 'a revision it does not serve is answered by its latest')
  c.notify('notifications/initialized')
  assert.deepEqual((await c.request('ping')).result, {})
  const listed = (await c.request('tools/list')).result.tools as { name: string; description: string; inputSchema: { type: string } }[]
  assert.deepEqual(listed.map((t) => t.name), ['calls', 'call', 'ask'])
  for (const t of listed) {
    assert.ok(t.description.length > 20, `${t.name} says what it does`)
    assert.equal(t.inputSchema.type, 'object')
  }
  assert.ok(c.lines.every((l) => JSON.parse(l).jsonrpc === '2.0'), 'stdout carries JSON-RPC alone')
  assert.equal(c.lines.length, 6, 'the notification got no answer')
})

test('a request with no initialize is answered, as revision 2026-07-28 sends it', async () => {
  const c = await mcp()
  const listed = await c.request('tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } })
  assert.equal(listed.result.tools.length, 3)
  const called = await c.request('tools/call', { name: 'calls', arguments: {}, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } })
  assert.equal(called.result.isError, undefined, called.result.content[0].text)
  const text = called.result.content[0].text as string
  assert.match(text, /^person\/profile person:person:profile items form: account\.profile \| people\.profile$/m)
  assert.match(text, /^expense\/capture expense:expense:capture fields: day:date category:text\(travel\|food\) vat\?:money$/m, 'a command names the fields it declares')
  assert.match(text, /^circle-person\/mandates \?agent$/m)
  assert.match(text, /^tasks$/m)
  assert.deepEqual(server.opened, [c.device], 'it signed in by its own device')
})

test('an unknown method, an unknown tool and a line that is no JSON are refused; a failing tool is an error result', async () => {
  const c = await mcp()
  assert.equal((await c.request('resources/list')).error?.code, -32601)
  assert.equal((await c.request('tools/call', { name: 'nothing', arguments: {} })).error?.code, -32602)
  assert.equal((await c.send('{not json')).error.code, -32700)
  const bad = await c.request('tools/call', { name: 'call', arguments: { feat: '../session', verb: 'x' } })
  assert.equal(bad.result.isError, true)
  assert.match(bad.result.content[0].text, /feat and verb are names/)
  const missing = await c.request('tools/call', { name: 'ask', arguments: { path: 'nowhere/at-all' } })
  assert.equal(missing.result.isError, true)
  assert.match(missing.result.content[0].text, /^404/)
  assert.equal((await c.request('ping')).result !== undefined, true, 'and it still answers')
})

test('it refuses to start without its server, its agent or a keystore that answers', async () => {
  await assert.rejects(client('', scribe, keys.env.DBUS_SESSION_BUS_ADDRESS), /exited 2: cella mcp: name the coop’s server/)
  await assert.rejects(client(server.base, scribe, 'unix:path=/nonexistent/bus'), /exited 2: cella mcp: no keystore answers: the Secret Service said/)
})
