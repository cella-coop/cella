import type { Db } from '@cella/org-db'
import { commitmentKey, fields, type Committed, type Evolved } from '../../../shared/models/evolve.ts'

// A personal value as the fold writes it: `redacted` where a commitment
// was applied, an erasure leaving it so, and null where the log kept none.
const written = (c: Committed | null) => (c ? 'redacted' : null)

// Each way the rows of one table, by id, differ from those evolved: a row
// on one side alone or one unlike its other, compared key by key.
const differs = (what: string, evolved: Map<string, Record<string, unknown>>, held: Map<string, Record<string, unknown>>): string[] => {
  const differ: string[] = []
  for (const [id, r] of evolved) {
    const keys = Object.keys(r).sort()
    const want = JSON.stringify(r, keys)
    const got = held.has(id) ? JSON.stringify(held.get(id), keys) : 'nothing'
    if (want !== got) {
      differ.push(`${what} ${id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!evolved.has(id)) {
      differ.push(`${what} ${id}: folded, and evolved from no entry`)
    }
  }
  return differ
}

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// people and devices `db`, a folded scope, holds differ from `state`,
// evolved from its log: a person or a device on one side alone or one
// whose row is unlike its other, every column of `person.person` and
// `person.device` but each one's circle, which circle-person's default
// sets, a personal value as the fold writes it; and a commitment to a
// name, an email, a phone or a device's label the fold applied that
// evolve does not hold, or one evolve holds that the fold did not apply,
// an erasure taking it from both.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const people = await db.query<Record<string, unknown> & { address: string }>('SELECT address, name, email, phone, discloses FROM person.person ORDER BY address')
  const devices = await db.query<Record<string, unknown> & { key: string }>(
    `SELECT encode(key, 'hex') AS key, alg, address, label, to_char(enrolled, 'YYYY-MM-DD') AS enrolled,
       encode(enrolled_by, 'hex') AS enrolled_by, to_char(revoked, 'YYYY-MM-DD') AS revoked
     FROM person.device ORDER BY key`,
  )
  const differ = [
    ...differs(
      'person',
      new Map([...state.people].map(([a, p]) => [a, { address: p.address, name: written(p.name), email: written(p.email), phone: written(p.phone), discloses: p.discloses }])),
      new Map(people.rows.map((r) => [r.address, r])),
    ),
    ...differs(
      'device',
      new Map([...state.devices].map(([k, d]) => [k, { ...d, label: written(d.label) }])),
      new Map(devices.rows.map((r) => [r.key, r])),
    ),
  ]
  const made = new Set([...state.commitments.values()].map(commitmentKey))
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT c.field || ' ' || c.subject || ' ' || c.n || ' ' || encode(c.commitment, 'hex') AS c FROM cella.commitment c WHERE c.field = ANY($1)`,
    [fields],
  )
  const folded = new Set(applied.map((r) => r.c))
  for (const c of folded) {
    if (!made.has(c)) {
      differ.push(`commitment ${c}: folded, and evolved from no entry`)
    }
  }
  for (const c of made) {
    if (!folded.has(c)) {
      differ.push(`commitment ${c}: evolved, and not folded`)
    }
  }
  return differ
}
