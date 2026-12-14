import type { Db } from '@cella/org-db'
import type { Duties, Terms } from '../../../shared/models/circle.ts'
import type { Circles } from '../../ports/index.ts'

// The Circles port over `circle.*`, each statement on the transaction it
// is opened on, which `write` hands a handler's state.
export const postgres = (tx: Db): Circles => ({
  async create(input) {
    await tx.query(`INSERT INTO circle.circle (id, name, purpose) VALUES ($1, $2, $3)`, [input.id, input.name, input.purpose])
    const { rows } = await tx.query<{ bundle: string[]; copies: { mandate: number; template: number }[] }>(
      `SELECT circle.bundle(cella.verdict_date()) AS bundle, circle.furnish($1, cella.verdict_date()) AS copies`,
      [input.id],
    )
    return { bundle: rows[0].bundle.map(Number), copies: rows[0].copies }
  },

  async amend(circle, given) {
    const { rows } = await tx.query<Required<Terms>>(
      `SELECT name, purpose, procedure FROM circle.circle WHERE id = $1 FOR NO KEY UPDATE`,
      [circle],
    )
    const was: Terms = Object.fromEntries(Object.keys(given).map((t) => [t, rows[0]?.[t as keyof Terms] ?? null]))
    await tx.query(
      `UPDATE circle.circle SET name = coalesce($2, name), purpose = coalesce($3, purpose), procedure = coalesce($4, procedure) WHERE id = $1`,
      [circle, given.name ?? null, given.purpose ?? null, given.procedure ?? null],
    )
    return was
  },

  // It takes the root's lock first, in a statement of its own, so the
  // layout it reads after is the newest, which a concurrent arrangement
  // may have changed while it waited.
  async arrange(circle, features) {
    const locked = await tx.query(`SELECT id FROM circle.circle WHERE id = $1 AND assembly FOR NO KEY UPDATE`, [circle])
    if (!locked.rowCount) {
      return { groups: [], was: '', installed: [], waiting: [] }
    }
    const { rows } = await tx.query<{ was: string; flaw: string | null; installed: string[]; waiting: string[] }>(
      `SELECT w.was, circle.listing_flaw($1, $2, w.was, w.waiting) AS flaw, ARRAY(SELECT circle.installed()) AS installed, w.waiting
       FROM (SELECT circle.layout() AS was, ARRAY(SELECT circle.waiting()) AS waiting) w`,
      [circle, features],
    )
    const was = rows[0]?.was ?? ''
    const installed = rows[0]?.installed ?? []
    const waiting = rows[0]?.waiting ?? []
    if (rows[0]?.flaw) {
      return { groups: [], was, installed, waiting }
    }
    const grouped = await tx.query<{ groups: string[] }>(`SELECT circle.grouped($1) AS groups`, [features])
    const groups = grouped.rows[0]?.groups ?? []
    await tx.query(`SELECT circle.lay($1, $2, $3)`, [features, groups, installed])
    return { groups, was, installed, waiting }
  },

  async show(input) {
    await tx.query(`SELECT id FROM circle.circle WHERE id = $1 FOR NO KEY UPDATE`, [input.circle])
    const { rows } = await tx.query<{ was: boolean }>(
      `SELECT EXISTS (SELECT FROM circle.shown s WHERE s.circle = $1 AND s."group" = $2) AS was`,
      [input.circle, input.group],
    )
    await tx.query(`SELECT circle.show($1, $2, $3)`, [input.circle, input.group, input.shown])
    return rows[0]?.was ?? false
  },

  async hide(input) {
    await tx.query(`SELECT id FROM circle.circle WHERE id = $1 FOR NO KEY UPDATE`, [input.circle])
    const { rows } = await tx.query<{ was: boolean }>(
      `SELECT EXISTS (SELECT FROM circle.hidden h WHERE h.circle = $1 AND h.feat = $2) AS was`,
      [input.circle, input.item],
    )
    await tx.query(`SELECT circle.hide($1, $2, $3)`, [input.circle, input.item, input.hidden])
    return rows[0]?.was ?? false
  },

  async enable(input) {
    await tx.query(`SELECT id FROM circle.circle WHERE id = $1 FOR NO KEY UPDATE`, [input.circle])
    const { rows } = await tx.query<{ was: boolean }>(`SELECT circle.enabled($1, $2) AS was`, [input.circle, input.feature])
    await tx.query(`SELECT circle.enable($1, $2, $3)`, [input.circle, input.feature, input.enabled])
    return rows[0]?.was ?? false
  },

  async install(names) {
    const { rows } = await tx.query<{ was: string[]; feats: string[] }>(
      `SELECT ARRAY(SELECT circle.live()) AS was,
              ARRAY(SELECT f FROM circle.named($1) f WHERE f NOT IN (SELECT circle.live()) ORDER BY f) AS feats`,
      [names],
    )
    const { was, feats } = rows[0]
    await tx.query(`SELECT circle.install($1)`, [feats])
    return { feats, was }
  },

  async retire(names) {
    const { rows } = await tx.query<{ was: string[]; feats: string[]; grafts: string[] }>(
      `SELECT w.was, w.feats, ARRAY(SELECT circle.joints(w.feats)) AS grafts
       FROM (SELECT ARRAY(SELECT circle.live()) AS was,
                    ARRAY(SELECT f FROM circle.named($1) f WHERE f IN (SELECT circle.live()) ORDER BY f) AS feats) w`,
      [names],
    )
    const { was, feats, grafts } = rows[0]
    await tx.query(`SELECT circle.retire($1, cella.verdict_date())`, [feats])
    return { feats, grafts, was }
  },

  async icon(circle, icon) {
    const { rowCount } = await tx.query('UPDATE circle.circle SET icon = $2 WHERE id = $1', [circle, icon])
    return Boolean(rowCount)
  },

  async keep(view, input) {
    await tx.query(
      `INSERT INTO circle.view (id, circle, collection, name, spec, published)
       SELECT $1::text, $2::text, $3::text, $4::text, $5::jsonb, $6::boolean WHERE jsonb_typeof($5::jsonb) = 'object'`,
      [view, input.circle, input.collection, input.name, input.spec, input.published],
    )
  },

  // No key lock: a row referring to a circle is still written meanwhile.
  async hold(circles) {
    await tx.query(`SELECT id FROM circle.circle WHERE id = ANY ($1) ORDER BY id FOR NO KEY UPDATE`, [circles])
  },

  async make(input) {
    await tx.query('SELECT circle.free($1)', [input.id])
    await tx.query(`INSERT INTO circle.role (id, circle, name, duty, holders) VALUES ($1, $2, $3, $4, $5)`, [
      input.id,
      input.circle,
      input.name,
      input.duty,
      input.holders,
    ])
  },

  async remake(role, given) {
    const { rows } = await tx.query<Required<Duties>>(`SELECT name, duty, holders FROM circle.role WHERE id = $1 FOR UPDATE`, [role])
    const was: Duties = Object.fromEntries(Object.keys(given).map((t) => [t, rows[0]?.[t as keyof Duties] ?? null]))
    await tx.query(
      `UPDATE circle.role SET name = coalesce($2, name), duty = coalesce($3, duty), holders = CASE WHEN $5 THEN $4::int ELSE holders END WHERE id = $1`,
      [role, given.name ?? null, given.duty ?? null, given.holders ?? null, 'holders' in given],
    )
    return was
  },

  async seat(input) {
    const { rows } = await tx.query<{ id: string; since: string }>(
      !input.role
        ? `INSERT INTO circle.member (circle, person, since)
           VALUES ($1, $2, cella.verdict_date())
           RETURNING id, to_char(since, 'YYYY-MM-DD') AS since`
        : `INSERT INTO circle.tenure (circle, holder, role, since)
           VALUES ($1, $2, $3, cella.verdict_date())
           RETURNING id, to_char(since, 'YYYY-MM-DD') AS since`,
      !input.role ? [input.circle, input.member] : [input.circle, input.member, input.role],
    )
    return { seat: Number(rows[0].id), since: rows[0].since }
  },

  async unseat(input) {
    const { rows } = await tx.query<{ id: string; until: string }>(
      !input.role
        ? `UPDATE circle.member SET until = cella.verdict_date()
           WHERE circle = $1 AND person = $2 AND until IS NULL
           RETURNING id, to_char(until, 'YYYY-MM-DD') AS until`
        : `UPDATE circle.tenure SET until = cella.verdict_date()
           WHERE circle = $1 AND holder = $2 AND role = $3 AND until IS NULL
           RETURNING id, to_char(until, 'YYYY-MM-DD') AS until`,
      !input.role ? [input.circle, input.member] : [input.circle, input.member, input.role],
    )
    return { seat: Number(rows[0]?.id ?? 0), until: rows[0]?.until ?? '' }
  },

  async seatRole(input) {
    const { rows } = await tx.query<{ id: string; since: string }>(
      `INSERT INTO circle.member (circle, role, since)
       VALUES ($1, $2, cella.verdict_date())
       RETURNING id, to_char(since, 'YYYY-MM-DD') AS since`,
      [input.circle, input.role],
    )
    return { seat: Number(rows[0].id), since: rows[0].since }
  },

  async unseatRole(input) {
    const { rows } = await tx.query<{ id: string; until: string }>(
      `UPDATE circle.member SET until = cella.verdict_date()
       WHERE circle = $1 AND role = $2 AND until IS NULL
       RETURNING id, to_char(until, 'YYYY-MM-DD') AS until`,
      [input.circle, input.role],
    )
    return { seat: Number(rows[0]?.id ?? 0), until: rows[0]?.until ?? '' }
  },
})
