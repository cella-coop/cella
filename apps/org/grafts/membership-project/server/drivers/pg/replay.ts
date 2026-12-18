import { whole, type Db } from '@cella/org-db'
import type { Evolved, Shared } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// shares and project members `db`, a folded scope, holds differ from `state`,
// evolved from its log: a share or a project's members on one side alone, a share of
// another project, member, currency, amount or day, or a project's
// members of another lead or others, on its other. Every column but a share's
// circle. Where `only` names projects, theirs alone.
export async function against(db: Db, state: Evolved, only?: string[]): Promise<string[]> {
  const { rows: shares } = await db.query<Omit<Shared, 'id' | 'amount'> & { id: string; amount: string }>(
    `SELECT id::text AS id, project, member, currency, cella.minor(amount)::text AS amount, to_char(granted, 'YYYY-MM-DD') AS granted
     FROM membership_project.share WHERE $1::text[] IS NULL OR project = ANY($1) ORDER BY id`,
    [only ?? null],
  )
  const { rows: members } = await db.query<{ project: string; lead: string | null; members: string[] }>(
    `SELECT c.project, l.member AS lead, coalesce((SELECT array_agg(m.member ORDER BY m.member) FROM membership_project.member m WHERE m.project = c.project), '{}') AS members
     FROM (SELECT project FROM membership_project.lead UNION SELECT project FROM membership_project.member) c
     LEFT JOIN membership_project.lead l ON l.project = c.project
     WHERE $1::text[] IS NULL OR c.project = ANY($1) ORDER BY c.project`,
    [only ?? null],
  )
  const ours = (project: string) => !only || only.includes(project)
  const differ: string[] = []
  const held = new Map(shares.map((r) => [Number(r.id), { ...r, id: Number(r.id), amount: whole(r.amount) }]))
  const said = (s: Shared) => `${s.amount} ${s.currency} of ${s.project} to ${s.member} on ${s.granted}`
  for (const s of [...state.shares.values()].filter((s) => ours(s.project))) {
    const row = held.get(s.id)
    if (!row) {
      differ.push(`share ${s.id}: evolved ${said(s)}, and not folded`)
    } else if (said(row) !== said(s)) {
      differ.push(`share ${s.id}: evolved ${said(s)}, folded ${said(row)}`)
    }
  }
  for (const id of held.keys()) {
    if (!state.shares.has(id)) {
      differ.push(`share ${id}: folded, and evolved from no entry`)
    }
  }
  const folded = new Map(members.map((r) => [r.project, r]))
  const told = (c: { lead: string | null; members: string[] }) => `led by ${c.lead ?? 'no one'} with ${[...c.members].sort().join(', ') || 'no members'}`
  for (const c of [...state.placed.values()].filter((c) => ours(c.project))) {
    const row = folded.get(c.project)
    if (!row) {
      differ.push(`project members of ${c.project}: evolved ${told(c)}, and not folded`)
    } else if (told(row) !== told(c)) {
      differ.push(`project members of ${c.project}: evolved ${told(c)}, folded ${told(row)}`)
    }
  }
  for (const project of folded.keys()) {
    if (!state.placed.has(project)) {
      differ.push(`project members of ${project}: folded, and evolved from no entry`)
    }
  }
  return differ
}
