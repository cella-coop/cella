// The MCP shell's keystore, against gnome-keyring's Secret Service as the
// operating system's keystore: the shell makes the agent's key there once,
// finds the same key again as it starts again, and keeps one key per
// agent; the key outlives the keystore's restart, as the machine's;
// what it signs verifies against its device and nothing else does; the
// seam answers its device and a signature alone, and the shell holds its key
// as one WebCrypto refuses to export; any program running as the person reads the
// seed out of the keystore, as the docs say; and a key gone from the
// keystore is made again, another device its operator enrols. Run by
// `cella test slice mcp`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createPrivateKey, createPublicKey } from 'node:crypto'
import { verify } from '@cella/org-sign'
import { secrets, type Secrets } from './secrets.ts'

// Every key WebCrypto imports in this process, caught as it is imported:
// the shell's private keys, and the public keys verify imports.
const imported: CryptoKey[] = []
const importKey = crypto.subtle.importKey.bind(crypto.subtle)
crypto.subtle.importKey = (async (...a: Parameters<typeof importKey>) => {
  const k = await importKey(...a)
  imported.push(k as CryptoKey)
  return k
}) as typeof crypto.subtle.importKey

const { agent } = await import('../src/keystore.ts')

const scribe = 'scribe@lanterne.example'
const text = 'cella org 2026-10 session\nscope lanterne.example\n'
let store: Secrets

before(async () => {
  store = await secrets()
  process.env.DBUS_SESSION_BUS_ADDRESS = store.env.DBUS_SESSION_BUS_ADDRESS
})

after(async () => {
  await store?.stop()
})

const kept = async (address: string) => (await store.tool('lookup', 'application', 'cella', 'agent', address)).trim()

test('the shell makes the agent’s key in the keystore once, and finds the same key as it starts again', async () => {
  const first = await agent(scribe)
  assert.match(first.device, /^[0-9a-f]{64}$/)
  assert.deepEqual(Object.keys(first).sort(), ['device', 'sign'], 'the seam answers its device and a signature, and nothing else')
  assert.match(await kept(scribe), /^[0-9a-f]{64}$/, 'the keystore keeps its seed under the agent’s address')
  const again = await agent(scribe)
  assert.equal(again.device, first.device, 'a restarted shell signs with the key the keystore kept')
  const other = await agent('clerk@lanterne.example')
  assert.notEqual(other.device, first.device, 'each agent has a key of its own')
})

test('the key outlives the keystore’s restart', async () => {
  const before = (await agent(scribe)).device
  await store.restart()
  const after = await agent(scribe)
  assert.equal(after.device, before, 'the keyring kept it on disk, and the shell finds it again')
  assert.ok(await verify(after.device, text, await after.sign(text), 'ed25519'))
})

test('what the keystore signs verifies against its device, and nothing else does', async () => {
  const keys = await agent(scribe)
  const sig = await keys.sign(text)
  assert.match(sig, /^[0-9a-f]{128}$/)
  assert.ok(await verify(keys.device, text, sig, 'ed25519'))
  assert.ok(!(await verify(keys.device, 'another text', sig, 'ed25519')))
  const other = await agent('clerk@lanterne.example')
  assert.ok(!(await verify(other.device, text, sig, 'ed25519')))
})

test('the shell holds the key as one WebCrypto refuses to export', async () => {
  await agent(scribe)
  const held = imported.filter((k) => k.type === 'private')
  assert.ok(held.length > 0)
  for (const k of held) {
    assert.equal(k.extractable, false)
    assert.deepEqual(k.usages, ['sign'])
    await assert.rejects(crypto.subtle.exportKey('pkcs8', k), 'WebCrypto refuses to export it')
  }
})

test('any program running as the person reads the seed out of the keystore, as the docs say', async () => {
  const keys = await agent(scribe)
  const seed = Buffer.from(await kept(scribe), 'hex')
  const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed])
  const pub = createPublicKey(createPrivateKey({ key: der, format: 'der', type: 'pkcs8' })).export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex')
  assert.equal(pub, keys.device, 'secret-tool lookup answers the agent’s private key')
})

test('a key gone from the keystore is made again, another device', async () => {
  const before = (await agent(scribe)).device
  await store.tool('clear', 'application', 'cella', 'agent', scribe)
  assert.equal(await kept(scribe).catch(() => ''), '')
  const after = await agent(scribe)
  assert.notEqual(after.device, before, 'its operator enrols the new one')
})
