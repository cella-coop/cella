import type { Alg } from './device.ts'

// A person as core reads them; `id` is their address. Whether they are
// a member or a worker is the feats', membership's and employment's,
// which add their fields beside these.
export interface Person {
  id: string
  address: string
  name: string
  email: string | null
  phone: string | null
}

// Someone a feat's write brings in, by the address they sign with: an
// invitation, a hire or a person contact, which may give their email
// and phone. A person already known keeps their name and details. Core's
// graft bringing an agent in names its kind, `agent`, and its owning
// circle; anyone else is a person of the column's default circle.
export interface Enter {
  address: string
  name: string
  email?: string | null
  phone?: string | null
  kind?: 'person' | 'agent'
  circle?: string | null
}

// A person's own fields; only those given change. Email and phone are
// optional, and the person may erase them (`forget`).
export interface Profile {
  person: string
  name?: string
  email?: string | null
  phone?: string | null
}

// The fields a profile write changed: the log commits to their values,
// which are personal data, and keeps them in the vault.
export interface Profiled {
  person: string
  fields: string[]
}

// A person opts their own figures in or out of open books' disclosure
// rule, which then binds them though they stood outside the electorate
// of the motion that adopted it. Only the person makes it, and its entry
// carries the flag and no figure.
export interface Disclose {
  person: string
  discloses: boolean
}

// A person erases their own contact details.
export interface Forget {
  person: string
}

// A founder, whom an org's founding brings in as a person, by the address
// they sign with and their name, with the one device they sign with: its
// public key in hex, the algorithm it is in and its label.
export interface Founder {
  address: string
  name: string
  key: string
  alg: Alg
  label: string
}

// The founders of an org, which person's part of its founding writes.
export interface Found {
  founders: Founder[]
}

// The founders as the founding wrote them: each by their address and
// the key of the device it enrolled, on the founding day.
export interface Founded {
  founders: { address: string; key: string; alg: Alg; enrolled: string }[]
}
