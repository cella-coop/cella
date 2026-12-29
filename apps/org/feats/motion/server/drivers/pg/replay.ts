import type { Db } from '@cella/org-db'
import { acted, canonical, commitments, type Evolved } from '../../../shared/models/evolve.ts'

// The personal columns whose commitments the fold applies.
const fields = ['motion.motion.title', 'motion.motion.body', 'motion.option.text', 'motion.message.body', 'motion.vote.stance', 'motion.ballot.ranks']

// A JSON value as text, its keys in order at every depth, as two sides
// holding it alike print it alike.
const canon = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(canon).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(',')}}`
      : JSON.stringify(v ?? null)

// Each way `held`, rows by their key, differs from `want`, rows evolve
// made, named by `what`: a row on one side alone or one unlike its other.
function unlike(what: string, want: Map<string, Record<string, unknown>>, held: Map<string, Record<string, unknown>>): string[] {
  const differ: string[] = []
  for (const [k, w] of want) {
    const keys = Object.keys(w).sort()
    const row = held.get(k)
    const a = JSON.stringify(w, keys)
    const b = row ? JSON.stringify(row, keys) : 'nothing'
    if (a !== b) {
      differ.push(`${what} ${k}: evolved ${a}, folded ${b}`)
    }
  }
  for (const k of held.keys()) {
    if (!want.has(k)) {
      differ.push(`${what} ${k}: folded, and evolved from no entry`)
    }
  }
  return differ
}

const by = <R extends object>(rows: R[], key: (r: R) => string, json: string[] = []) =>
  new Map(rows.map((r) => [key(r), { ...r, ...Object.fromEntries(json.map((c) => [c, canon((r as Record<string, unknown>)[c])])) } as Record<string, unknown>]))

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// motions, options, actions, stances, ballots and messages `db`, a folded scope, holds
// differ from `state`, evolved from its log: a row on one side alone or
// one unlike its other, a message's mentions and links left out, each
// personal column as the fold writes it; and a commitment to a title, a
// text, a message or a stance the fold applied that evolve does not
// hold, an option's text among them, or one evolve holds that the fold did not apply, an erasure
// taking it from both. The roll, those counted and the procedures are
// left out, as evolve leaves them.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const read = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows
  const motions = await read(
    `SELECT m.id, m.circle, m.author, m.proposer, m.title, m.method, m.procedure, m.ballot, to_char(m.proposed, 'YYYY-MM-DD') AS proposed,
            to_char(m.deadline, 'YYYY-MM-DD') AS deadline, m.body, to_char(m.closed, 'YYYY-MM-DD') AS closed, m.cutoff::float8 AS cutoff
     FROM motion.motion m ORDER BY m.id`,
  )
  const options = await read(
    `SELECT o.motion, o.n, o.proposer, o.text, o.link, o.version, o.hash, o.attachment, o.circle FROM motion.option o ORDER BY o.motion, o.n`,
  )
  const actions = await read(`SELECT a.motion, a.n, a.kind, a.args, a.option, a.circle FROM motion.action a ORDER BY a.motion, a.n`)
  const votes = await read(
    `SELECT v.receipt::float8 AS receipt, v.motion, v.member, v.stance, to_char(v.at, 'YYYY-MM-DD') AS at, v.circle FROM motion.vote v ORDER BY v.receipt`,
  )
  // A ballot's ranks as canonical JSON, as evolve holds them, or the
  // marker a commitment leaves.
  const ballots = (
    await read(`SELECT b.receipt::float8 AS receipt, b.motion, b.member, b.ranks, to_char(b.at, 'YYYY-MM-DD') AS at, b.circle FROM motion.ballot b ORDER BY b.receipt`)
  ).map((r): Record<string, unknown> => ({ ...r, ranks: String(r.ranks).startsWith('{') ? canonical(JSON.parse(String(r.ranks))) : r.ranks }))
  const messages = await read(
    `SELECT g.receipt::float8 AS receipt, g.motion, g.member, g.reply::float8 AS reply, g.body, to_char(g.at, 'YYYY-MM-DD') AS at, g.circle
     FROM motion.message g ORDER BY g.receipt`,
  )
  const differ = [
    ...unlike(
      'motion',
      by([...state.motions.values()].map((m) => ({ ...m, title: m.title.value, body: m.body.value })), (m) => m.id),
      by(motions, (r) => String(r.id)),
    ),
    ...unlike('option', by([...state.options.values()].map((o) => ({ ...o, text: o.text.value })), acted), by(options, (r) => acted(r as { motion: string; n: number }))),
    ...unlike('action', by([...state.actions.values()], acted, ['args']), by(actions, (r) => acted(r as { motion: string; n: number }), ['args'])),
    ...unlike('stance', by([...state.votes.values()].map((v) => ({ ...v, stance: v.stance.value })), (v) => String(v.receipt)), by(votes, (r) => String(r.receipt))),
    ...unlike('ballot', by([...state.ballots.values()].map((b) => ({ ...b, ranks: b.ranks.value })), (b) => String(b.receipt)), by(ballots, (r) => String(r.receipt))),
    ...unlike('message', by([...state.messages.values()].map((g) => ({ ...g, body: g.body.value })), (g) => String(g.receipt)), by(messages, (r) => String(r.receipt))),
  ]
  const made = new Set(commitments(state))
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
