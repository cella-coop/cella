// A device's algorithm, through person's keyring and the notary: an
// enrolment names its key's algorithm, and one naming none, or a key not of
// the algorithm it names, is refused; a P-256 device, enrolled by its
// person's current Ed25519 key, signs a write the notary accepts by the
// algorithm its line names and the log verifies, the same key named Ed25519
// refused; the same write signed on another algorithm than its key's, or
// with its s high, is refused; and what `@cella/org-sign` signs on either
// algorithm, its own `verify` and the notary take alike, each by the algorithm
// named. Run by `cella test slice person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { digest, fixture, lowered, message, signer, verify, type Device, type Json, type Signer } from '@cella/org-sign'
import { enrolDevice } from '../server/api/index.ts'

const enrol = single(enrolDevice)

const db = new pg.Client()
const scope = 'algs.example'
const camille = 'camille@algs.example'
const laptop = fixture(camille, 'laptop')
const key = fixture(camille, 'key', 'p256')
const as = (sign: Signer): Deps => ({ db, actor: camille, sign })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

// The proof `sign` makes, changed by `change` before it is sent.
const changed = (sign: Signer, change: (p: Awaited<ReturnType<Signer>>) => void): Signer => async (op, request) => {
  const p = await sign(op, request)
  change(p)
  return p
}

const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (b) => parseInt(b, 16))
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')

// P-256's order: a low s becomes high as the order less s.
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n
const raised = (sig: string) => {
  const s = BigInt(`0x${sig.slice(64)}`)
  return s > N / 2n ? sig : sig.slice(0, 64) + (N - s).toString(16).padStart(64, '0')
}

before(async () => {
  await db.connect()
  // Every actor holds every power, and every feature is enabled
  // everywhere, in place of core's guards, which read seats, mandates and
  // a layout this test does not make; person's own keyring and guards
  // judge every write.
  for (const fn of ['circle_person.empowered(jsonb)', 'circle.enabling(jsonb)']) {
    await db.query(`DELETE FROM cella.guard WHERE fn = to_regprocedure($1)`, [fn])
  }
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Camille')`, [camille])
  await db.query(`INSERT INTO person.device (circle, key, alg, address, label, enrolled) VALUES ('ag', decode($1, 'hex'), 'ed25519', $2, 'laptop', '2026-10-01')`, [(await laptop).key, camille])
})

after(async () => {
  await db.end()
})

test('an enrolment naming no algorithm, or a key not of the algorithm it names, is refused naming it', async () => {
  const p256 = await key
  const none = await enrol({ address: camille, label: 'security key', key: p256.key } as Parameters<typeof enrol>[0], as(signer(scope, camille, laptop)))
  assert.match(reason(none), /an enrolment names its key's algorithm, ed25519 or p256, and this one names none/)
  const other = await enrol({ address: camille, label: 'security key', key: p256.key, alg: 'secp256k1' } as unknown as Parameters<typeof enrol>[0], as(signer(scope, camille, laptop)))
  assert.match(reason(other), /a device's algorithm is ed25519 or p256, not secp256k1/)
  const misnamed = await enrol({ address: camille, label: 'security key', key: p256.key, alg: 'ed25519' }, as(signer(scope, camille, laptop)))
  assert.match(reason(misnamed), /an Ed25519 device key is 32 bytes, in hex/)
  // The table refuses it too, should a write reach it unchecked.
  await db.query('BEGIN')
  await assert.rejects(
    db.query(`INSERT INTO person.device (circle, key, alg, address, label, enrolled) VALUES ('ag', decode($1, 'hex'), 'ed25519', $2, 'misnamed', '2026-10-01')`, [p256.key, camille]),
    /device_fits/,
  )
  await db.query('ROLLBACK')
})

test('a P-256 device enrolled by a current Ed25519 key signs a write the notary accepts, its line naming its algorithm', async () => {
  const p256 = await key
  assert.equal(p256.alg, 'p256')
  assert.match(p256.key, /^0[23][0-9a-f]{64}$/)
  const enrolled = await enrol({ address: camille, label: 'security key', key: p256.key, alg: 'p256' }, as(signer(scope, camille, laptop)))
  assert.equal(enrolled.state, 'settled', reason(enrolled))

  // The P-256 device signs the next enrolment, which names it as the
  // device that signed.
  const tablet = await fixture(camille, 'tablet')
  const signed = await enrol({ address: camille, label: 'tablet', key: tablet.key, alg: 'ed25519' }, as(signer(scope, camille, p256)))
  assert.equal(signed.state, 'settled', reason(signed))
  const { rows } = await db.query<{ key: string; alg: string; by: string | null }>(
    `SELECT encode(key, 'hex') AS key, alg, encode(enrolled_by, 'hex') AS by FROM person.device WHERE address = $1`,
    [camille],
  )
  const order = [(await laptop).key, p256.key, tablet.key]
  assert.deepEqual(rows.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)), [
    { key: (await laptop).key, alg: 'ed25519', by: null },
    { key: p256.key, alg: 'p256', by: (await laptop).key },
    { key: tablet.key, alg: 'ed25519', by: p256.key },
  ])
  const receipt = await db.query<{ device: string; alg: string }>(`SELECT encode(device, 'hex') AS device, alg FROM cella.receipt ORDER BY n DESC LIMIT 1`)
  assert.deepEqual(receipt.rows[0], { device: p256.key, alg: 'p256' }, 'the receipt keeps the algorithm its device signed on')
  const { rows: verified } = await db.query<{ ok: boolean }>('SELECT cella.verify_log() AS ok')
  assert.equal(verified[0]?.ok, true)
})

test('the same write signed on another algorithm than its key\'s is refused, saying to sign on the algorithm its line names', async () => {
  const phone = await fixture(camille, 'phone')
  const p256 = signer(scope, camille, key)
  const asked = { address: camille, label: 'phone', key: phone.key, alg: 'ed25519' } as const
  const unnamed = await enrol(asked, as(changed(p256, (p) => delete p.alg)))
  assert.match(reason(unnamed), /^person:device:enrol is signed as Ed25519 by device [0-9a-f]{16}, whose key is no Ed25519 key: sign it on the algorithm its line in the keyring names/)
  const named = await enrol(asked, as(changed(signer(scope, camille, laptop), (p) => (p.alg = 'p256'))))
  assert.match(reason(named), /^person:device:enrol is signed as P-256 by device [0-9a-f]{16}, whose key is no P-256 key/)
  const high = await enrol(asked, as(changed(p256, (p) => (p.sig = raised(p.sig)))))
  assert.match(reason(high), /s is high: lower it to the order less s/)
})

test('what the signer signs on either algorithm, its own verify and the notary take alike', async () => {
  const request: Json = { address: camille, label: 'watch', key: 'aa'.repeat(32) }
  for (const device of [await laptop, await key] as Device[]) {
    const proof = await signer(scope, camille, device)('person:device:enrol', request)
    const text = message({ scope, op: 'person:device:enrol', actor: camille, device: device.key, request: await digest(request, proof.salt), nonce: proof.nonce, alg: device.alg })
    assert.equal(text.split('\n')[0], device.alg === 'p256' ? 'cella org 2026-12 write p256' : 'cella org 2026-10 write')
    assert.equal(await verify(device.key, text, proof.sig, device.alg), true, device.alg)
    assert.equal(await verify(device.key, `${text} `, proof.sig, device.alg), false, device.alg)
    const other = device.alg === 'p256' ? 'ed25519' : 'p256'
    assert.equal(await verify(device.key, text, proof.sig, other), false, `${device.alg} named ${other}: verified by the algorithm named, never the key's length`)
    if (device.alg === 'p256') {
      assert.equal(hex(lowered(unhex(proof.sig))), proof.sig, 'the signer sends s low')
      assert.equal(await verify(device.key, text, raised(proof.sig), device.alg), false, 'a high s verifies nowhere')
    }
  }
})
