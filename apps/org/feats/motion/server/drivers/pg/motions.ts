import type { Db } from '@cella/org-db'
import { acted, empty, type ActionRow, type MessageRow, type MotionRow, type OptionRow, type Said } from '../../../shared/models/evolve.ts'
import type { Ballot, Stance } from '../../../shared/models/motion.ts'
import type { By, Decision, Motions, Open } from '../../ports/index.ts'

// Who writes, the person the write's transaction reads for (`write` sets
// it), and the verdict date.
const by = `coalesce(cella.reader(), '') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// A personal value the load leaves uncommitted, as evolve reads only that
// it is there.
const unread = (subject: string): Said => ({ value: null, commitment: null, n: 0, subject })

type Row = Omit<MotionRow, 'title' | 'body'>
type Reply = Omit<MessageRow, 'motion' | 'body'>

// The Motions port over `motion.*`, on the reader's connection for a load
// and for `decide`, and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Motions => ({
  async lock() {
    await tx.query(`SELECT pg_advisory_xact_lock(hashtext('motion.motion'))`)
  },

  // The year's next number, by the greatest the year holds, as the
  // numbering's lock leaves it.
  async number(procedure) {
    const { rows } = await tx.query<{ motion: string; procedure: { method: string; ballot: Ballot } | null } & By>(
      `SELECT 'm-' || v.y || '-' || lpad(x.next::text, greatest(3, length(x.next::text)), '0') AS motion,
              (SELECT json_build_object('method', p.method, 'ballot', p.ballot) FROM motion.procedure p WHERE p.id = $1) AS procedure,
              ${by}
       FROM (SELECT to_char(cella.verdict_date(), 'YYYY') AS y) v
       CROSS JOIN LATERAL (
         SELECT coalesce(max(split_part(d.id, '-', 3)::int), 0) + 1 AS next
         FROM motion.motion d WHERE d.id LIKE 'm-' || v.y || '-%'
       ) x`,
      [procedure],
    )
    const { actor, today, ...numbered } = rows[0]
    return { ...numbered, by: { actor, today } }
  },

  // Under the row-level policies of whoever the connection reads as, so a
  // motion its reader cannot read is none.
  async load(motion, reply = null) {
    const { rows } = await tx.query<{
      motion: Row | null
      options: Omit<OptionRow, 'motion' | 'text'>[]
      actions: Omit<ActionRow, 'motion'>[]
      reply: Reply | null
    }>(
      `SELECT (SELECT row_to_json(r) FROM (
                 SELECT d.id, d.circle, d.author, d.proposer, d.method, d.procedure, d.ballot,
                        to_char(d.proposed, 'YYYY-MM-DD') AS proposed, to_char(d.deadline, 'YYYY-MM-DD') AS deadline,
                        to_char(d.closed, 'YYYY-MM-DD') AS closed, d.cutoff
                 FROM motion.motion d WHERE d.id = $1) r) AS motion,
              coalesce((SELECT json_agg(json_build_object('n', o.n, 'proposer', o.proposer, 'link', o.link, 'version', o.version, 'hash', o.hash,
                                                   'attachment', o.attachment, 'circle', o.circle) ORDER BY o.n)
                        FROM motion.option o WHERE o.motion = $1), '[]') AS options,
              coalesce((SELECT json_agg(json_build_object('n', a.n, 'kind', a.kind, 'args', a.args, 'option', a.option, 'circle', a.circle) ORDER BY a.n)
                        FROM motion.action a WHERE a.motion = $1), '[]') AS actions,
              (SELECT row_to_json(g) FROM (
                 SELECT m.receipt, m.member, m.reply, to_char(m.at, 'YYYY-MM-DD') AS at, m.circle
                 FROM motion.message m WHERE m.motion = $1 AND m.receipt = $2) g) AS reply`,
      [motion, reply],
    )
    const { motion: m, options, actions, reply: g } = rows[0]
    if (!m) {
      return null
    }
    const state = empty()
    state.motions.set(m.id, { ...m, cutoff: m.cutoff === null ? null : Number(m.cutoff), title: unread(m.proposer), body: unread(m.proposer) })
    for (const o of options) {
      state.options.set(acted({ motion: m.id, n: o.n }), { ...o, motion: m.id, text: unread(o.proposer) })
    }
    for (const a of actions) {
      state.actions.set(acted({ motion: m.id, n: a.n }), { ...a, motion: m.id })
    }
    if (g) {
      const message = { ...g, receipt: Number(g.receipt), reply: g.reply === null ? null : Number(g.reply) }
      state.messages.set(message.receipt, { ...message, motion: m.id, body: unread(g.member) })
    }
    return state
  },

  async reading() {
    const { rows } = await tx.query<{ procedures: Record<string, string> | null; receipt: string } & By>(
      `SELECT (SELECT json_object_agg(p.id, p.method) FROM motion.procedure p) AS procedures, cella.receipt() AS receipt, ${by}`,
    )
    const { procedures, receipt, actor, today } = rows[0]
    return { procedures: new Map(Object.entries(procedures ?? {})), receipt: Number(receipt), by: { actor, today } }
  },

  async logged() {
    const { rows } = await tx.query<{ n: number }>(`SELECT coalesce((SELECT h.n FROM cella.head h), 0)::float8 AS n`)
    return rows[0].n
  },

  async roll(motion) {
    const { rows } = await tx.query<{ member: string }>('SELECT member FROM motion.roll WHERE motion = $1 ORDER BY member', [motion])
    return rows.map((r) => r.member)
  },

  async adopted(motion) {
    const { rows } = await tx.query<{ policy: string; n: number }>('SELECT id AS policy, n FROM policy.policy WHERE motion = $1 ORDER BY n', [motion])
    return rows
  },

  async propose(next, words, template) {
    const { rowCount } = await tx.query(
      `INSERT INTO motion.motion (id, circle, author, proposer, title, method, procedure, ballot, proposed, deadline, body, template)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (id) DO NOTHING`,
      [next.id, next.circle, next.author, next.proposer, words.title, next.method, next.procedure, next.ballot, next.proposed, next.deadline, words.body, template ?? null],
    )
    return rowCount === 1
  },

  async offer(option, words) {
    await tx.query(
      'INSERT INTO motion.option (motion, n, proposer, text, link, version, hash, attachment) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
      [option.motion, option.n, option.proposer, words, option.link, option.version, option.hash, option.attachment],
    )
  },

  async act(motion, n, kind, args, option) {
    await tx.query('INSERT INTO motion.action (motion, n, kind, args, option) VALUES ($1, $2, $3, $4, $5)', [motion, n, kind, args, option])
  },

  async fix(motion) {
    await tx.query('SELECT motion.fix($1)', [motion])
  },

  async vote(next, stance) {
    const { rowCount } = await tx.query(
      `INSERT INTO motion.vote (receipt, motion, member, stance, at)
       SELECT $1, d.id, $3, $4, $5 FROM motion.motion d WHERE d.id = $2 AND d.closed IS NULL`,
      [next.receipt, next.motion, next.member, stance, next.at],
    )
    return rowCount === 1
  },

  // The ranks as JSON, which the table keeps as text, so the fold's and
  // the guard's read them alike.
  async cast(next, ranks) {
    const { rowCount } = await tx.query(
      `INSERT INTO motion.ballot (receipt, motion, member, ranks, at)
       SELECT $1, d.id, $3, $4::jsonb::text, $5 FROM motion.motion d WHERE d.id = $2 AND d.closed IS NULL`,
      [next.receipt, next.motion, next.member, JSON.stringify(ranks), next.at],
    )
    return rowCount === 1
  },

  async stance(motion, member, ranks) {
    const { rows } = await tx.query<{ stance: Stance }>('SELECT motion.ballot_stance($1, $2, $3::jsonb) AS stance', [motion, member, JSON.stringify(ranks)])
    return rows[0].stance
  },

  async post(next, body) {
    const { rows } = await tx.query<{ mentions: string[]; links: string[] }>(
      `INSERT INTO motion.message (receipt, motion, member, reply, body, at)
       SELECT $1, d.id, $3, $4, $5, $6 FROM motion.motion d WHERE d.id = $2 AND d.closed IS NULL
       RETURNING mentions, links`,
      [next.receipt, next.motion, next.member, next.reply, body, next.at],
    )
    return rows[0] ?? null
  },

  async close(next) {
    const { rowCount } = await tx.query('UPDATE motion.motion SET closed = $2, cutoff = $3 WHERE id = $1 AND closed IS NULL', [
      next.id,
      next.closed,
      next.cutoff,
    ])
    return rowCount === 1
  },

  async count(motion) {
    await tx.query('SELECT motion.count($1)', [motion])
  },

  async replacing(circle, kind, replaces, applies, by) {
    const { rows } = await tx.query<{ flaw: string | null }>('SELECT motion.replacement_flaw($1, $2, $3, $4::date, $5) AS flaw', [
      circle,
      kind,
      replaces,
      applies,
      by,
    ])
    return rows[0].flaw
  },

  async procedure(policy) {
    await tx.query('SELECT motion.procedure_from($1)', [policy])
  },

  async elect(policy) {
    await tx.query('SELECT motion.elect($1)', [policy])
  },

  async hash(policy) {
    const { rows } = await tx.query<{ hash: string }>(`SELECT encode(hash, 'hex') AS hash FROM policy.policy WHERE id = $1`, [policy])
    return rows[0].hash
  },

  async decide(asked) {
    const { rows } = await tx.query<Decision>(
      `SELECT d.decider, c.name,
              (SELECT coalesce(r.name, g.name) FROM (SELECT) x
               LEFT JOIN circle.role r ON r.id = $3 LEFT JOIN circle.circle g ON g.id = $8) AS grantee,
              (SELECT x.power || ' from ' || coalesce(r.name, g.name, CASE WHEN k.id IS NOT NULL THEN 'the members of ' || coalesce(kc.name, 'every circle') END, x.grantee)
               FROM circle.mandate x
               LEFT JOIN circle.role r ON r.id = x.grantee LEFT JOIN circle.circle g ON g.id = x.grantee
               LEFT JOIN circle.grantee k ON k.id = x.grantee AND k.kind = 'members' LEFT JOIN circle.circle kc ON kc.id = k.circle
               WHERE x.policy = $4) AS mandate,
              (SELECT s.policy FROM circle.disclosed(cella.verdict_date()) s) AS standing,
              coalesce(CASE WHEN $2 = 'withhold' THEN motion.withhold_flaw($1, $4, cella.verdict_date()) END, f.reason) AS flaw,
              f.field
       FROM circle.circle c
       CROSS JOIN LATERAL (
         SELECT CASE WHEN $2 IN ('revoke', 'change') THEN (SELECT r.circle FROM policy.policy r WHERE r.id = $4)
                     WHEN $2 IN ('disclose', 'withhold') THEN circle.assembly()
                     ELSE coalesce($9, motion.decider(c.id, ARRAY['adopt-policy', $5::jsonb ->> 'power'], cella.verdict_date(), $5::jsonb)) END AS decider
       ) d
       LEFT JOIN LATERAL motion.grant_flaw(d.decider, $6, coalesce($7::date, $10::date, cella.verdict_date()), $11::date) f ON $6 IS NOT NULL
       WHERE c.id = $1`,
      [asked.circle, asked.kind, asked.role, asked.policy, asked.grant, asked.wording, asked.from, asked.grantee, asked.issuer, asked.deadline, asked.until],
    )
    return rows[0] ?? null
  },
})
