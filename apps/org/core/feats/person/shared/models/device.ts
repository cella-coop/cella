// The algorithm a device's key is in, as its enrolment names it: Ed25519, or
// ECDSA over P-256, which hardware holds.
export type Alg = 'ed25519' | 'p256'

export const algs: readonly Alg[] = ['ed25519', 'p256']

// Whether `key`, in hex, lower case, is a key of `alg`, as
// `person.device` checks it: 32 bytes of Ed25519, or a P-256 point
// compressed in 33, its first byte 2 or 3. It names no algorithm: the
// enrolment does.
export function fits(alg: Alg, key: string): boolean {
  return alg === 'p256' ? /^0[23][0-9a-f]{64}$/.test(key) : /^[0-9a-f]{64}$/.test(key)
}

// A device as the feat reads it; `id` is its public key in hex.
export interface Device {
  id: string
  key: string
  alg: Alg
  address: string
  label: string
  enrolled: string
  revoked: string | null
  state: 'current' | 'revoked'
}

// A device a person enrols for their own address: its public key in hex,
// generated on the device, whose private key never leaves it, and the
// algorithm it is in, which the enrolment names and the notary verifies its
// signatures by.
export interface Enrol {
  address: string
  label: string
  key: string
  alg: Alg
}

export interface Enrolled {
  address: string
  label: string
  key: string
  alg: Alg
  // The device that signed the enrolment, by its public key in hex.
  by: string
  enrolled: string
}

// A device, by its public key in hex, that its holder revokes from
// another of their devices.
export interface Revoke {
  key: string
}

export interface Revoked {
  key: string
  revoked: string
}
