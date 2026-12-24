// A member's device signs every write it asks for. The signature covers a
// domain-separated text naming the scope, the op, the actor, the device,
// the request's digest and a single-use nonce, so it names its request and
// counts once; the notary checks it in `cella.submit` before any guard runs.
// Only WebCrypto is used, Ed25519, ECDSA over P-256 and SHA-256, so the
// same code signs in a browser and in Node. The message format is
// `cella_guards::sign`'s.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

// The algorithm a device's key is on: Ed25519, or P-256, which hardware holds.
export type Alg = 'ed25519' | 'p256'

// What a handler hands the notary beside the request, in hex: the signing
// device's public key, the request's salt, the nonce and the signature,
// and the algorithm for a P-256 device, Ed25519 where it names none.
export interface Proof {
  device: string
  salt: string
  nonce: string
  sig: string
  alg?: Alg
}

// Signs one write. On a member's device it signs on the spot; a server
// handing on a request returns the proof that came with it.
export type Signer = (op: string, request: Json) => Promise<Proof>

// A device key: its address, its algorithm, its public key in hex, 32 bytes
// of Ed25519 or a P-256 point compressed in 33, and the private key,
// which never leaves the device.
export interface Device {
  address: string
  alg: Alg
  key: string
  secret: CryptoKey
}

export const WRITE = 'cella org 2026-10 write'

// A P-256 device's write is a signed type of its own.
export const WRITE_P256 = 'cella org 2026-12 write p256'

const ED25519 = { name: 'Ed25519' }

const P256 = { name: 'ECDSA', namedCurve: 'P-256' }

const P256_SIGN = { name: 'ECDSA', hash: 'SHA-256' }

// P-256's order, n: a signature's s is low at most n / 2.
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n

export const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (b) => parseInt(b, 16))

const utf8 = (s: string) => new TextEncoder().encode(s)

const base64url = (s: string) =>
  Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0))

// Whether `key`, in hex, is a public key of `alg`: 64 digits of
// Ed25519, or 66 of a compressed P-256 point, its first byte 2 or 3. It
// names no algorithm: a key's algorithm is the one its enrolment named.
export function fits(alg: Alg, key: string): boolean {
  return alg === 'p256' ? /^0[23][0-9a-f]{64}$/.test(key) : /^[0-9a-f]{64}$/.test(key)
}

// A request as the notary reads it: bytes as hex, undefined fields
// dropped, integers only, as the log's canonical JSON allows.
export function plain(v: unknown): Json {
  if (v instanceof Uint8Array) {
    return hex(v)
  }
  if (v === null || typeof v === 'boolean' || typeof v === 'string') {
    return v
  }
  if (typeof v === 'number') {
    if (!Number.isSafeInteger(v)) {
      throw new Error(`a signed request holds integers only, got ${v}`)
    }
    return v
  }
  if (Array.isArray(v)) {
    return v.map((x) => (x === undefined ? null : plain(x)))
  }
  if (typeof v === 'object') {
    const out: { [key: string]: Json } = {}
    for (const [k, x] of Object.entries(v)) {
      if (x !== undefined) {
        out[k] = plain(x)
      }
    }
    return out
  }
  throw new Error(`a signed request holds no ${typeof v}`)
}

// Keys sorted by their UTF-16 code units, as the default sort orders them
// and RFC 8785 asks, no whitespace: the same text the notary hashes.
export function canonical(v: Json): string {
  if (Array.isArray(v)) {
    return `[${v.map(canonical).join(',')}]`
  }
  if (v !== null && typeof v === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  }
  return JSON.stringify(v)
}

// The request's digest: SHA-256 over the canonical JSON of the request and
// its salt, in hex. A fresh salt each write keeps the digest the log holds
// from confirming a guess of what the member typed.
export async function digest(request: Json, salt: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(canonical({ request, salt })))))
}

// A write as its device signs it, and the algorithm the device signs on,
// Ed25519 where it names none.
export interface Signed {
  scope: string
  op: string
  actor: string
  device: string
  request: string
  nonce: string
  alg?: Alg
}

// The first line a write signed on `alg` opens with.
const writes = (alg: Alg) => (alg === 'p256' ? WRITE_P256 : WRITE)

// The exact text a device signs, one `name value` line each, under the
// first line of the algorithm it names.
export const message = (m: Signed) =>
  `${writes(m.alg ?? 'ed25519')}\nscope ${m.scope}\nop ${m.op}\nactor ${m.actor}\ndevice ${m.device}\nrequest ${m.request}\nnonce ${m.nonce}\n`

// A P-256 public key, compressed: its first byte 2 or 3 by its y's
// parity, then its x, from the uncompressed point WebCrypto exports.
function compressed(raw: Uint8Array): string {
  return hex(new Uint8Array([2 + (raw[64] & 1), ...raw.slice(1, 33)]))
}

const big = (bytes: Uint8Array) => BigInt(`0x${hex(bytes) || '0'}`)

const bytes32 = (n: bigint) => unhex(n.toString(16).padStart(64, '0'))

// A P-256 signature, `r ‖ s` in 64 bytes, with its s low, at most half
// the curve's order, as the notary takes it: a high s becomes the order
// less s, which verifies the same text, so a write has one signature.
export function lowered(sig: Uint8Array): Uint8Array {
  const s = big(sig.slice(32))
  return s > N / 2n ? new Uint8Array([...sig.slice(0, 32), ...bytes32(N - s)]) : sig
}

// Signs `text` with `device` on its algorithm: an Ed25519 signature, or a
// P-256 one with its s low.
async function signing(device: Device, text: string): Promise<Uint8Array> {
  if (device.alg === 'p256') {
    return lowered(new Uint8Array(await crypto.subtle.sign(P256_SIGN, device.secret, utf8(text))))
  }
  return new Uint8Array(await crypto.subtle.sign(ED25519, device.secret, utf8(text)))
}

// A key from its 32-byte seed: Ed25519's seed, or P-256's private scalar,
// wrapped as PKCS #8, which WebCrypto imports.
async function fromSeed(address: string, seed: Uint8Array, alg: Alg): Promise<Device> {
  if (alg === 'p256') {
    const der = new Uint8Array([...unhex('3041020100301306072a8648ce3d020106082a8648ce3d030107042730250201010420'), ...seed])
    const secret = await crypto.subtle.importKey('pkcs8', der, P256, true, ['sign'])
    const jwk = await crypto.subtle.exportKey('jwk', secret)
    return { address, alg, key: compressed(new Uint8Array([4, ...base64url(jwk.x ?? ''), ...base64url(jwk.y ?? '')])), secret }
  }
  const der = new Uint8Array([...unhex('302e020100300506032b657004220420'), ...seed])
  const secret = await crypto.subtle.importKey('pkcs8', der, ED25519, true, ['sign'])
  const jwk = await crypto.subtle.exportKey('jwk', secret)
  return { address, alg, key: hex(base64url(jwk.x ?? '')), secret }
}

// A fresh device key, as a device makes one, on `alg`, Ed25519 by
// default; its private key cannot be exported.
export async function generate(address: string, alg: Alg = 'ed25519'): Promise<Device> {
  const pair = (await crypto.subtle.generateKey(alg === 'p256' ? P256 : ED25519, false, ['sign', 'verify'])) as CryptoKeyPair
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  return { address, alg, key: alg === 'p256' ? compressed(raw) : hex(raw), secret: pair.privateKey }
}

// TEST-ONLY. A fixture's device key, derived from its address and label so
// that the seed and the tests hold the same key. Anyone can derive it: it
// must never be enrolled for a real member. A P-256 fixture's label is
// its own, so it derives a key of its own.
export async function fixture(address: string, label: string, alg: Alg = 'ed25519'): Promise<Device> {
  const seed = await crypto.subtle.digest('SHA-256', utf8(`cella fixture device key, test-only, never a member's\n${address}\n${label}`))
  return fromSeed(address, new Uint8Array(seed), alg)
}

// Signs as `actor` with `device`, a fresh salt and nonce each write; a
// P-256 device's proof names its algorithm.
export function signer(scope: string, actor: string, device: Device | Promise<Device>): Signer {
  return async (op, request) => {
    const d = await device
    const salt = hex(crypto.getRandomValues(new Uint8Array(32)))
    const nonce = hex(crypto.getRandomValues(new Uint8Array(16)))
    const text = message({ scope, op, actor, device: d.key, request: await digest(request, salt), nonce, alg: d.alg })
    const sig = hex(await signing(d, text))
    return d.alg === 'p256' ? { device: d.key, salt, nonce, sig, alg: d.alg } : { device: d.key, salt, nonce, sig }
  }
}

export const SESSION = 'cella org 2026-10 session'

// A P-256 device's session opening is a signed type of its own.
export const SESSION_P256 = 'cella org 2026-12 session p256'

// A session's opening, and the algorithm its device signs on, Ed25519 where
// it names none.
export interface Opening {
  scope: string
  actor: string
  device: string
  challenge: string
  alg?: Alg
}

// The exact text a device signs to open a session: the server's
// single-use challenge, so a signature opens one session and no other.
export const opening = (o: Opening) =>
  `${o.alg === 'p256' ? SESSION_P256 : SESSION}\nscope ${o.scope}\nactor ${o.actor}\ndevice ${o.device}\nchallenge ${o.challenge}\n`

// Signs a session's opening as `actor` with `device`; the signature in hex.
export async function open(scope: string, actor: string, device: Device, challenge: string): Promise<string> {
  return hex(await signing(device, opening({ scope, actor, device: device.key, challenge, alg: device.alg })))
}

// Whether `sig`, in hex, is the signature of `text` by the device whose
// public key is `key`, in hex, on `alg`, the one its line in the
// keyring names, never read off the key's length; a P-256 signature only
// with its s low, as the notary takes it.
export async function verify(key: string, text: string, sig: string, alg: Alg): Promise<boolean> {
  if (!fits(alg, key) || !/^[0-9a-f]{128}$/.test(sig)) {
    return false
  }
  if (alg === 'p256') {
    const s = unhex(sig)
    if (lowered(s) !== s) {
      return false
    }
    const pub = await crypto.subtle.importKey('raw', unhex(key), P256, false, ['verify'])
    return crypto.subtle.verify(P256_SIGN, pub, s, utf8(text))
  }
  const pub = await crypto.subtle.importKey('raw', unhex(key), ED25519, false, ['verify'])
  return crypto.subtle.verify(ED25519, pub, unhex(sig), utf8(text))
}

// 32 random bytes in hex, as an invitation's link holds.
export const random = () => hex(crypto.getRandomValues(new Uint8Array(32)))

// SHA-256 in hex of the bytes a hex string holds, as a link's digest.
export async function sha256(s: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', unhex(s))))
}
