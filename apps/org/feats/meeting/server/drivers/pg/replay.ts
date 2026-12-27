import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'

const field = 'meeting.item.presenter'

// A meeting as its fold writes it, but its agenda and the items struck
// from it, and each item of its agenda as the fold writes it, its
// presenter `redacted`, the fold opening no commitment.
const meetingRow = ({ agenda: _, struck: __, ...m }: Evolved) => m
const itemRows = (m: Evolved) =>
  m.agenda.map(({ presenter: _, id, ...i }) => ({ ...i, id: String(id), meeting: m.id, presenter: 'redacted' }))

// Each way the rows `rows` differ from those `want` names by their key,
// a row on one side alone or one unlike its other.
const differing = (what: string, want: Map<string, object>, rows: (Record<string, unknown> & { key: string })[]) => {
  const held = new Map(rows.map(({ key, ...r }) => [key, r]))
  const differ: string[] = []
  for (const [key, row] of want) {
    const keys = Object.keys(row).sort()
    const got = held.get(key)
    const a = JSON.stringify(row, keys)
    const b = got ? JSON.stringify(got, keys) : 'nothing'
    if (a !== b) {
      differ.push(`${what} ${key}: evolved ${a}, folded ${b}`)
    }
  }
  for (const key of held.keys()) {
    if (!want.has(key)) {
      differ.push(`${what} ${key}: folded, and evolved from no entry`)
    }
  }
  return differ
}

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// meetings and agenda items `db`, a folded scope, holds differ from
// `state`, evolved from its log: a meeting or an item on one side alone
// or one whose row is unlike its other, every column but a meeting's
// body, and a presenter's commitment the fold applied that evolve does
// not hold, or one evolve holds that the fold did not apply, an erasure
// taking it from both.
export async function against(db: Db, state: Map<string, Evolved>): Promise<string[]> {
  const { rows: meetings } = await db.query<Record<string, unknown> & { key: string }>(
    `SELECT m.id AS key, m.id, m.circle, m.title, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, m.place, m.link,
       to_char(m.scheduled, 'YYYY-MM-DD') AS scheduled, m.status, to_char(m.settled, 'YYYY-MM-DD') AS settled,
       to_char(m.minuted, 'YYYY-MM-DD') AS minuted
     FROM meeting.meeting m ORDER BY m.id`,
  )
  const { rows: items } = await db.query<Record<string, unknown> & { key: string }>(
    `SELECT i.id::text AS key, i.id::text AS id, i.meeting, i.circle, i.pos, i.title, i.presenter, i.minutes
     FROM meeting.item i ORDER BY i.id`,
  )
  const all = [...state.values()]
  const differ = [
    ...differing('meeting', new Map(all.map((m) => [m.id, meetingRow(m)])), meetings),
    ...differing('item', new Map(all.flatMap(itemRows).map((i) => [i.id, i])), items),
  ]
  const made = new Set(all.flatMap((m) => [...m.agenda, ...m.struck].flatMap((i) => (i.presenter.commitment ? [`${i.id} ${i.presenter.n} ${i.presenter.commitment}`] : []))))
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment WHERE field = $1`,
    [field],
  )
  const folded = new Set(applied.map((r) => r.c))
  for (const c of folded) {
    if (!made.has(c)) {
      differ.push(`commitment ${field} ${c}: folded, and evolved from no entry`)
    }
  }
  for (const c of made) {
    if (!folded.has(c)) {
      differ.push(`commitment ${field} ${c}: evolved, and not folded`)
    }
  }
  return differ
}
