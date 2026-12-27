// Where the agent's key lives: a seam that answers two things alone, the
// device's public key and a signature of a text, so no caller of the shell
// holds the private key or a way to export it. The backend built here is
// the operating system's keystore on Linux, the Secret Service, reached by
// libsecret's `secret-tool` over the session's D-Bus: it keeps the agent's
// Ed25519 seed under the attributes `application cella` and `agent
// <address>`, on disk in the person's keyring, across the shell's restarts,
// the keystore's and the machine's. The shell reads the seed as it starts,
// or makes one where the keystore holds none and stores it there, never in
// a file of its own, and keeps it as a WebCrypto key it made unextractable,
// the seed's bytes zeroed. The keystore is readable by any program running as
// the person, as `secret-tool lookup` shows: the key is not
// non-exportable, which only hardware makes a key, and hardware holds
// P-256, which the notary does not verify yet.

import { spawn } from 'node:child_process'
import { createPrivateKey, createPublicKey, randomBytes } from 'node:crypto'

export interface Keystore {
  // The Ed25519 public key, lowercase hex of its 32 raw bytes, as
  // `person.device.key` stores it.
  readonly device: string
  // The signature of `text`, its UTF-8 bytes, in hex, as the sign lib's
  // signer makes one.
  sign(text: string): Promise<string>
}

// An Ed25519 private key's PKCS #8 encoding before its 32-byte seed
// (RFC 8410).
const PKCS8 = Buffer.from('302e020100300506032b657004220420', 'hex')

// `secret-tool` run with `args`, `input` on its stdin, and what it
// printed and how it exited.
function tool(args: string[], input = ''): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('secret-tool', args, { stdio: ['pipe', 'pipe', 'pipe'] })
    let out = ''
    let err = ''
    child.stdout.on('data', (c) => (out += c))
    child.stderr.on('data', (c) => (err += c))
    child.on('error', (e) => reject(new Error(`no Secret Service client: secret-tool, libsecret's, could not run: ${e.message}`)))
    child.on('close', (code) => resolve({ code: code ?? 1, out, err: err.trim() }))
    // A tool that exits before it reads its stdin, as one does when no
    // Secret Service answers, closes the pipe under this write: its exit and
    // stderr say what happened, so the write's EPIPE is not the answer.
    child.stdin.on('error', () => {})
    child.stdin.end(input)
  })
}

// The seed the keystore keeps for `agent`, or null where it keeps none.
async function find(agent: string): Promise<Buffer | null> {
  const a = await tool(['lookup', 'application', 'cella', 'agent', agent])
  if (a.err) {
    throw new Error(`no keystore answers: the Secret Service said ${a.err}`)
  }
  const hex = a.out.trim()
  if (a.code !== 0 || !hex) {
    return null
  }
  if (!/^[0-9a-f]{64}$/.test(hex)) {
    throw new Error(`the keystore keeps something for ${agent} that is no Ed25519 seed`)
  }
  return Buffer.from(hex, 'hex')
}

// A fresh seed, stored in the keystore for `agent` and read back from it.
async function make(agent: string): Promise<Buffer> {
  const seed = randomBytes(32)
  const hex = seed.toString('hex')
  seed.fill(0)
  const a = await tool(['store', '--label', `cella ${agent}`, 'application', 'cella', 'agent', agent], hex)
  if (a.code !== 0 || a.err) {
    throw new Error(`the keystore refused to keep the agent's key: ${a.err || `secret-tool exited ${a.code}`}`)
  }
  const kept = await find(agent)
  if (!kept) {
    throw new Error(`the keystore took the agent's key and holds none for ${agent}`)
  }
  return kept
}

// The key the keystore keeps for `agent`, made there where it keeps none;
// it signs in this process, by a key WebCrypto refuses to export.
export async function agent(address: string): Promise<Keystore> {
  if (process.platform !== 'linux') {
    throw new Error(`no keystore is built for ${process.platform}: the shell keeps an agent's key in the Secret Service, on Linux; the macOS Keychain and Windows' DPAPI are not built yet`)
  }
  const seed = (await find(address)) ?? (await make(address))
  const der = Buffer.concat([PKCS8, seed])
  let key: CryptoKey
  let device: string
  try {
    key = await crypto.subtle.importKey('pkcs8', der, { name: 'Ed25519' }, false, ['sign'])
    device = createPublicKey(createPrivateKey({ key: der, format: 'der', type: 'pkcs8' })).export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex')
  } finally {
    seed.fill(0)
    der.fill(0)
  }
  return {
    device,
    sign: async (text) => Buffer.from(await crypto.subtle.sign('Ed25519', key, new TextEncoder().encode(text))).toString('hex'),
  }
}
