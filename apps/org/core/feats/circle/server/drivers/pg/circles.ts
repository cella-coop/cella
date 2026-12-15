import type { Db } from '@cella/org-db'
import type { Terms } from '../../../shared/models/circle.ts'
import { none, type EvolvedMember, type EvolvedRole, type EvolvedTenure } from '../../../shared/models/evolve.ts'
import type { By, Circles } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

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

  async role(id) {
    const { rows } = await tx.query<{ r: EvolvedRole | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT id, circle, name, duty, holders FROM circle.role WHERE id = $1) r) AS r, ${by}`,
      [id],
    )
    const { r, actor, today } = rows[0]
    const held = none()
    if (r) {
      held.roles.set(r.id, r)
    }
    return { held, by: { actor, today } }
  },

  // A person's seat is a membership or a tenure by the role it names; a
  // role's, its membership. The oldest running first, the one a seat ends.
  async seats(named, fresh) {
    const where = named.member === null
      ? `FROM circle.member s WHERE s.circle = $1::text AND s.role = $3::text AND s.person IS NULL AND $2::text IS NULL`
      : named.role === null
        ? `FROM circle.member s WHERE s.circle = $1::text AND s.person = $2::text AND s.role IS NULL AND $3::text IS NULL`
        : `FROM circle.tenure s WHERE s.circle = $1::text AND s.holder = $2::text AND s.role = $3::text`
    const columns = named.member !== null && named.role !== null
      ? `s.id::float8 AS id, s.holder, s.role, s.circle`
      : `s.id::float8 AS id, s.circle, s.person, s.role`
    const { rows } = await tx.query<{ running: Record<string, unknown>[]; seat: number | null } & By>(
      `SELECT coalesce((SELECT json_agg(r ORDER BY r.id) FROM (
           SELECT ${columns}, to_char(s.since, 'YYYY-MM-DD') AS since, to_char(s.until, 'YYYY-MM-DD') AS until
           ${where} AND s.until IS NULL) r), '[]') AS running,
         CASE WHEN $4::boolean THEN nextval('circle.seat_id')::float8 END AS seat, ${by}`,
      [named.circle, named.member, named.role, fresh],
    )
    const { running, seat, actor, today } = rows[0]
    const held = none()
    for (const r of running) {
      if ('holder' in r) {
        held.tenures.set(Number(r.id), r as unknown as EvolvedTenure)
      } else {
        held.members.set(Number(r.id), r as unknown as EvolvedMember)
      }
    }
    return { held, seat: seat === null ? null : Number(seat), by: { actor, today } }
  },

  // A role is made where its id is free (`circle.free`), and amended only
  // where its terms are still as loaded; a seat inserted by the id its
  // load reserved, and ended only where it still runs.
  async append(next, from) {
    for (const [id, r] of next.roles) {
      const was = from.roles.get(id)
      if (!was) {
        await tx.query('SELECT circle.free($1)', [id])
        await tx.query(`INSERT INTO circle.role (id, circle, name, duty, holders) VALUES ($1, $2, $3, $4, $5)`, [id, r.circle, r.name, r.duty, r.holders])
      } else if (r.name !== was.name || r.duty !== was.duty || r.holders !== was.holders) {
        const { rowCount } = await tx.query(
          `UPDATE circle.role SET name = $2, duty = $3, holders = $4
           WHERE id = $1 AND name = $5 AND duty = $6 AND holders IS NOT DISTINCT FROM $7::int`,
          [id, r.name, r.duty, r.holders, was.name, was.duty, was.holders],
        )
        if (rowCount !== 1) {
          return false
        }
      }
    }
    for (const [id, m] of next.members) {
      const was = from.members.get(id)
      if (!was) {
        await tx.query(`INSERT INTO circle.member (id, circle, person, role, since) VALUES ($1, $2, $3, $4, $5)`, [id, m.circle, m.person, m.role, m.since])
      } else if (m.until !== was.until && !(await ended(tx, 'circle.member', id, m.until))) {
        return false
      }
    }
    for (const [id, t] of next.tenures) {
      const was = from.tenures.get(id)
      if (!was) {
        await tx.query(`INSERT INTO circle.tenure (id, holder, role, circle, since) VALUES ($1, $2, $3, $4, $5)`, [id, t.holder, t.role, t.circle, t.since])
      } else if (t.until !== was.until && !(await ended(tx, 'circle.tenure', id, t.until))) {
        return false
      }
    }
    return true
  },
})

// Ends a seat of a table the append names, never a value, on its day,
// only where it still runs.
async function ended(tx: Db, table: 'circle.member' | 'circle.tenure', id: number, until: string | null): Promise<boolean> {
  const { rowCount } = await tx.query(`UPDATE ${table} SET until = $2 WHERE id = $1 AND until IS NULL`, [id, until])
  return rowCount === 1
}
