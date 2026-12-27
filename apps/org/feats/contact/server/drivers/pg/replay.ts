import type { Db } from '@cella/org-db'
import { personals, type Committed, type Evolved } from '../../../shared/models/evolve.ts'

const fields = personals.map((f) => `contact.contact.${f}`)

// A personal column as the fold writes it: `redacted` where a commitment
// stands and null where none does.
const redacted = (c: Committed | null) => (c ? 'redacted' : null)

// A row as the fold writes it: every column but the body and circle, its
// personal ones as `redacted`, its commitments compared apart.
const written = ({ commitments: _, ...c }: Evolved) => ({
  ...c,
  name: redacted(c.name),
  email: redacted(c.email),
  phone: redacted(c.phone),
  address: redacted(c.address),
})

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// contacts `db`, a folded scope, holds differ from `state`, evolved from
// its log: a contact on one side alone or one whose row is unlike its
// other, and a commitment the fold applied that evolve does not hold, or
// one evolve holds that the fold did not apply, an erasure taking it
// from both.
export async function against(db: Db, state: Map<string, Evolved>): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT c.id, c.kind, c.person, c.name, c.form, c.email, c.phone, c.address #>> '{}' AS address, c.parent, c.tags, c.client, c.archived
     FROM contact.contact c ORDER BY c.id`,
  )
  const held = new Map(rows.map((r) => [r.id, r]))
  const differ: string[] = []
  for (const c of state.values()) {
    const keys = Object.keys(written(c)).sort()
    const want = JSON.stringify(written(c), keys)
    const row = held.get(c.id)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`${c.id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!state.has(id)) {
      differ.push(`${id}: folded, and evolved from no entry`)
    }
  }
  const made = new Set([...state.values()].flatMap((c) => c.commitments.map((k) => `contact.contact.${k.field} ${c.id} ${k.n} ${k.commitment}`)))
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT field || ' ' || subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment WHERE field = ANY ($1)`,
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
