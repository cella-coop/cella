import { numbered, type Db, type Read } from '@cella/org-db'
import { leftBy } from '@cella/org-policy/api'
import type { Count, Motion, Detail, Effect, Given, Kind, Labelled, Option, Procedure, Summary } from '../../../shared/models/motion.ts'
import type { Message } from '../../../shared/models/thread.ts'

// Its circle by name, and its author by its grantee's name, a role's or a
// circle's, or its id where its reader reads neither, with the circle
// whose page names it: the circle itself, or the one its role is of, the
// motion's own for a role every working circle has.
const columns = `id, circle, coalesce((SELECT c.name FROM circle.circle c WHERE c.id = motion.circle), motion.circle) AS "circleName", author,
  coalesce((SELECT r.name FROM circle.role r WHERE r.id = motion.author),
           (SELECT c.name FROM circle.circle c WHERE c.id = motion.author), motion.author) AS "authorName",
  coalesce((SELECT coalesce(nullif(r.circle, '*'), motion.circle) FROM circle.role r WHERE r.id = motion.author), motion.author) AS "authorCircle",
  title, method, procedure, ballot, to_char(proposed, 'YYYY-MM-DD') AS proposed,
  to_char(deadline, 'YYYY-MM-DD') AS deadline, to_char(closed, 'YYYY-MM-DD') AS closed,
  concat_ws('/', template #>> '{parameters,form}', template #>> '{parameters,kind}', template #>> '{parameters,size}', template #>> '{parameters,books}')
    || '@' || (template ->> 'version') AS template`

// The motions as the collection lists them, open first, then the
// latest proposed.
export const listing: Read = {
  sql: `SELECT ${columns} FROM motion.motion`,
  order: `closed IS NOT NULL, proposed DESC, ${numbered('id', 'DESC')}`,
}

// Open motions first, then the latest proposed.
export async function motions(db: Db): Promise<Motion[]> {
  const { rows } = await db.query<Motion>(`SELECT ${columns} FROM motion.motion ORDER BY closed IS NOT NULL, proposed DESC, ${numbered('id', 'DESC')}`)
  return rows
}

// The motions of the ids asked, in their order, each with its proposal,
// every stance given on it, newest first, its deliberation in the order
// received, the defaults its actions left, and what its close carried,
// one the reader cannot read or that is not there left out: the motions,
// their procedures, stances, seats, tallies, actions and messages one
// query each, whatever the number of ids, and the defaults and effects
// motion by motion.
export async function motion(db: Db, ids: readonly string[]): Promise<Detail[]> {
  const found = await db.query<Omit<Detail, 'terms' | 'leaves' | 'close' | 'effects' | 'seated' | 'tally'>>(
    `SELECT ${columns}, body, cutoff::int AS cutoff FROM motion.motion WHERE id = ANY($1::text[])`,
    [ids],
  )
  if (!found.rows.length) {
    return []
  }
  const read = found.rows.map((r) => r.id)
  // Each one's procedure by its id, whether or not its policy is in force
  // now or its reader reads the register, which is the members'.
  const procedures = await db.query<Procedure>(
    `SELECT ${procedureColumns} FROM motion.procedure o WHERE o.id = ANY($1::text[])`,
    [[...new Set(found.rows.map((r) => r.procedure))]],
  )
  const given = await db.query<Given & { motion: string }>(
    `SELECT motion, receipt::text AS id, receipt::int AS receipt, member, stance, to_char(at, 'YYYY-MM-DD') AS at
     FROM motion.vote WHERE motion = ANY($1::text[]) ORDER BY receipt DESC`,
    [read],
  )
  // Whether the reader is on each one's roll, and what each counts so
  // far, by its own `motion.roll` and `motion.tally`: no graft needed to
  // say where and how one votes.
  const seated = await db.query<{ motion: string }>(`SELECT DISTINCT motion FROM motion.roll WHERE motion = ANY($1::text[]) AND member = cella.reader()`, [read])
  // The reader's latest ranked ballot on each, its ranks as they were
  // cast, behind the ballots' own read, which shows a member theirs.
  const ranked = await db.query<{ motion: string; ranks: string }>(
    `SELECT DISTINCT ON (motion) motion, ranks FROM motion.ballot
     WHERE motion = ANY($1::text[]) AND member = cella.reader() AND ranks <> 'redacted' ORDER BY motion, receipt DESC`,
    [read],
  )
  const tallies = await db.query<{ motion: string; passes: boolean | null; counted: number | null; given: number | null; quorate: boolean | null }>(
    `SELECT m.id AS motion, t.passes, t.counted::int AS counted, t.given::int AS given, t.quorate
     FROM unnest($1::text[]) AS m(id) CROSS JOIN LATERAL motion.tally(m.id) t`,
    [read],
  )
  // What each one's ranked ballots count, by its own `motion.option_tally`,
  // sealed as the tally is; no row for a motion of fewer than two options.
  const counts = await db.query<Count & { motion: string }>(
    `SELECT m.id AS motion, c.method, coalesce(c.rows, '[]') AS rows, c.chosen, c.tied, c.outcome
     FROM unnest($1::text[]) AS m(id) CROSS JOIN LATERAL motion.option_tally(m.id) c WHERE c.method IS NOT NULL`,
    [read],
  )
  const actions = await db.query<Labelled & { motion: string }>(
    `SELECT m.motion, m.n::text AS id, m.n, m.kind, k.label, k.fields, m.args, m.option
     FROM motion.action m JOIN motion.carries k ON k.kind = m.kind
     WHERE m.motion = ANY($1::text[]) ORDER BY m.motion, m.n`,
    [read],
  )
  // Its options, each file by its name as blob holds it, behind the
  // motion's own read, which these rows passed.
  const options = await db.query<Option & { motion: string }>(
    `SELECT o.motion, o.n, o.text, o.link, o.version, o.hash, o.attachment, blob.held(o.attachment) ->> 'name' AS file
     FROM motion.option o WHERE o.motion = ANY($1::text[]) ORDER BY o.motion, o.n`,
    [read],
  )
  const messages = await db.query<Message & { motion: string }>(
    `SELECT motion, receipt::int AS receipt, member, reply::int AS reply, body, mentions, links, to_char(at, 'YYYY-MM-DD') AS at
     FROM motion.message WHERE motion = ANY($1::text[]) ORDER BY receipt`,
    [read],
  )
  const by = new Map(found.rows.map((r) => [r.id, r]))
  const on = new Set(seated.rows.map((r) => r.motion))
  const left = await leftBy(db, read)
  const out: Detail[] = []
  for (const id of ids) {
    const m = by.get(id)
    if (!m) {
      continue
    }
    const procedure = procedures.rows.find((p) => p.id === m.procedure)
    if (!procedure) {
      throw new Error(`${id} is taken by ${m.procedure}, which is no procedure`)
    }
    const tally = tallies.rows.find((t) => t.motion === id)
    out.push({
      ...m,
      // Its terms are its procedure's, by the ballot it was proposed under.
      terms: { ...procedure, ballot: m.ballot },
      given: given.rows.filter((g) => g.motion === id).map(({ motion: _, ...g }) => g),
      options: options.rows.filter((o) => o.motion === id).map(({ motion: _, ...o }) => o),
      actions: actions.rows.filter((a) => a.motion === id).map(({ motion: _, ...a }) => a),
      messages: messages.rows.filter((g) => g.motion === id).map(({ motion: _, ...g }) => g),
      leaves: left[read.indexOf(id)],
      seated: on.has(id),
      ranks: ((r) => (r ? (JSON.parse(r.ranks) as Record<string, number>) : null))(ranked.rows.find((r) => r.motion === id)),
      tally: tally ? { passes: tally.passes, counted: tally.counted, given: tally.given, quorate: tally.quorate } : { passes: null, counted: null, given: null, quorate: null },
      count: ((c) => (c ? (({ motion: _, ...rest }) => rest as Count)(c) : null))(counts.rows.find((c) => c.motion === id)),
      ...(await effects(db, id, m.cutoff)),
    })
  }
  return out
}

// A procedure's terms, as a motion is taken by them.
const procedureColumns = `id, label, method,
  CASE WHEN share_num IS NULL THEN NULL ELSE json_build_array(share_num, share_den) END AS share,
  json_build_array(quorum_num, quorum_den) AS quorum, ballot, motion.consults(o.id) AS consult, ranked`

// The procedures a motion may be taken by, the built-in ones first: those
// whose policy is in force, or which name none.
export async function procedures(db: Db): Promise<Procedure[]> {
  const { rows } = await db.query<Procedure>(
    `SELECT ${procedureColumns}
     FROM motion.procedure o
     WHERE o.policy IS NULL OR EXISTS (
       SELECT FROM policy.policy r
       WHERE r.id = o.policy AND r.applies <= cella.verdict_date() AND (r.ends IS NULL OR r.ends > cella.verdict_date())
     )
     ORDER BY id NOT IN ('consent', 'majority', 'two-thirds', 'election'), label`,
  )
  return rows
}

// Every motion of the scope, the latest first, as a card draws it and a
// graft offers it: an embed in a document, a motion an agenda tables;
// a picker that searches replaces the list when they are many.
export async function summaries(db: Db): Promise<Summary[]> {
  const { rows } = await db.query<Summary>(
    `SELECT ${columns} FROM motion.motion ORDER BY proposed DESC, ${numbered('id', 'DESC')}`,
  )
  return rows
}

// Roles the acting member holds today, named for the New form. The
// motion's author guard checks the tenure again when the write settles.
export async function authors(db: Db, actor: string | null): Promise<{ value: string; label: string }[]> {
  if (!actor) return []
  const { rows } = await db.query<{ value: string; label: string }>(
    `SELECT DISTINCT r.id AS value, r.name AS label
     FROM circle.tenure t JOIN circle.role r ON r.id = t.role
     WHERE t.holder = $1 AND (t.since IS NULL OR t.since <= cella.verdict_date())
       AND (t.until IS NULL OR t.until > cella.verdict_date())
     ORDER BY label, value`, [actor],
  )
  return rows
}

// The kinds of action the grafts register, by label.
export async function kinds(db: Db): Promise<Kind[]> {
  const { rows } = await db.query<Kind>('SELECT kind, label, fields FROM motion.carries ORDER BY label')
  return rows
}

// The effects a motion's close carried, from the log: its close's entry,
// the decision whose receipt is the motion's cutoff, and every entry after
// it and before the next decision's, since a write's entries are
// consecutive and each effect follows the decision or an earlier effect.
// An effect is named by the label of the kind whose op it is, where
// `motion.carries` registers one. A forgone one's reason is the one its
// entry keeps, which `motion.forgone` gives whoever reads the motion.
export async function effects(db: Db, motion: string, cutoff: number | null): Promise<{ close: number | null; effects: Effect[] }> {
  if (cutoff === null) {
    return { close: null, effects: [] }
  }
  const close = await db.query<{ n: number }>(`SELECT n::int AS n FROM cella.log WHERE receipt = $1 AND op = 'motion:motion:close'`, [cutoff])
  const n = close.rows[0]?.n
  if (n === undefined) {
    return { close: null, effects: [] }
  }
  const { rows } = await db.query<Effect>(
    `WITH next AS (SELECT min(d.n) AS n FROM cella.log d WHERE d.n > $1 AND d.receipt IS NOT NULL)
     SELECT l.n::text AS id, l.n::int AS entry, l.op, l.cause::int AS follows, l.settled,
            (SELECT k.label FROM motion.carries k WHERE k.op = l.op ORDER BY k.kind LIMIT 1) AS label,
            f.reason
     FROM cella.log l CROSS JOIN next LEFT JOIN motion.forgone($2) f ON f.entry = l.n
     WHERE l.n > $1 AND (next.n IS NULL OR l.n < next.n)
     ORDER BY l.n`,
    [n, motion],
  )
  return { close: n, effects: rows }
}

// The motions still open past their deadline, by id, the oldest deadline
// first (`motion.due`), which the server closes as the scope.
export async function due(db: Db): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>('SELECT id FROM motion.due()')
  return rows.map((r) => r.id)
}
