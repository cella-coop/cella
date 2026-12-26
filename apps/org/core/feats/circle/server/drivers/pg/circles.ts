import type { Db } from '@cella/org-db'
import { key, none, type Evolved, type EvolvedCircle, type EvolvedFeature, type EvolvedGroup, type EvolvedMember, type EvolvedRole, type EvolvedTenure } from '../../../shared/models/evolve.ts'
import type { By, Circles, Row } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// A circle's row as evolve holds it, by its id, `$1`.
const circled = `(SELECT row_to_json(c) FROM (SELECT id, name, assembly, purpose, procedure, icon FROM circle.circle WHERE id = $1) c) AS c`

// Each circle's row of a group shown, a menu item hidden or a feature
// enabled, by its table and the column naming what it shows, hides or
// enables.
const kinds: Record<Row, { table: string; of: string }> = {
  shown: { table: 'circle.shown', of: '"group"' },
  hidden: { table: 'circle.hidden', of: 'feat' },
  enabled: { table: 'circle.enabled_feature', of: 'feat' },
}

// The same JSON, compared, as two records evolve holds.
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// The Circles port over `circle.*`, each statement on the connection it
// is opened on: the reader's for a load, and for the rest the
// transaction `write` hands a handler's state.
export const postgres = (tx: Db): Circles => ({
  // Under the row-level policies of whoever the connection reads as, so a
  // circle its reader cannot read is none.
  async load(id) {
    const { rows } = await tx.query<{ c: EvolvedCircle | null }>(`SELECT ${circled}`, [id])
    const { c } = rows[0]
    if (!c) {
      return null
    }
    const held = none()
    held.circles.set(c.id, c)
    return held
  },

  async by() {
    const { rows } = await tx.query<By>(`SELECT ${by}`)
    return rows[0]
  },

  async logged() {
    const { rows } = await tx.query<{ n: number }>(`SELECT coalesce((SELECT h.n FROM cella.head h), 0)::float8 AS n`)
    return rows[0].n
  },

  async circle(id, lock) {
    if (lock) {
      await tx.query(`SELECT id FROM circle.circle WHERE id = $1 FOR NO KEY UPDATE`, [id])
    }
    const { rows } = await tx.query<{ c: EvolvedCircle | null } & By>(`SELECT ${circled}, ${by}`, [id])
    const { c, actor, today } = rows[0]
    const held = none()
    if (c) {
      held.circles.set(c.id, c)
    }
    return { held, by: { actor, today } }
  },

  async furnish(id) {
    const { rows } = await tx.query<{ bundle: string[]; copies: { mandate: number; template: number }[] }>(
      `SELECT circle.bundle(cella.verdict_date()) AS bundle, circle.furnish($1, cella.verdict_date()) AS copies`,
      [id],
    )
    return { bundle: rows[0].bundle.map(Number), copies: rows[0].copies }
  },

  // It takes the root's lock first, in a statement of its own, so the
  // layout it reads after is the newest, which a concurrent arrangement
  // may have changed while it waited; the ids its groups keep are read
  // only of a sound listing.
  async layout(circle, features) {
    const locked = await tx.query(`SELECT id FROM circle.circle WHERE id = $1 AND assembly FOR NO KEY UPDATE`, [circle])
    if (!locked.rowCount) {
      return null
    }
    const { rows } = await tx.query<{
      was: string; flaw: string | null; installed: string[]; waiting: string[]; c: EvolvedCircle; groups: EvolvedGroup[]; features: EvolvedFeature[]
      known: string[]; shown: { circle: string; group: string }[]; hidden: { circle: string; feat: string }[]
    } & By>(
      `SELECT w.was, circle.listing_flaw($1, $2, w.was, w.waiting) AS flaw, ARRAY(SELECT circle.installed()) AS installed, w.waiting, ${circled},
         coalesce((SELECT json_agg(g ORDER BY g.position) FROM (SELECT id, name, position FROM circle.feature_group) g), '[]') AS groups,
         coalesce((SELECT json_agg(f ORDER BY f.position) FROM (SELECT feat, "group", position FROM circle.feature) f), '[]') AS features,
         ARRAY(SELECT k.feat FROM circle.known k ORDER BY k.feat) AS known,
         coalesce((SELECT json_agg(s) FROM (SELECT circle, "group" FROM circle.shown) s), '[]') AS shown,
         coalesce((SELECT json_agg(h) FROM (SELECT circle, feat FROM circle.hidden) h), '[]') AS hidden, ${by}
       FROM (SELECT circle.layout() AS was, ARRAY(SELECT circle.waiting()) AS waiting) w`,
      [circle, features],
    )
    const r = rows[0]
    const held = none()
    held.circles.set(r.c.id, r.c)
    held.groups = new Map(r.groups.map((g) => [g.id, g]))
    held.features = new Map(r.features.map((f) => [f.feat, f]))
    held.known = new Set(r.known)
    held.shown = new Map(r.shown.map((s) => [key(s.circle, s.group), s]))
    held.hidden = new Map(r.hidden.map((h) => [key(h.circle, h.feat), h]))
    const groups = r.flaw ? [] : (await tx.query<{ groups: string[] }>(`SELECT circle.grouped($1) AS groups`, [features])).rows[0]?.groups ?? []
    return { held, by: { actor: r.actor, today: r.today }, was: r.was ?? '', installed: r.installed, waiting: r.waiting, flaw: r.flaw, groups }
  },

  // The circle's lock first, before its submit takes the log's head as
  // every write does; the group or the menu item with it, held against
  // an arrangement dropping it, so one dropped meanwhile is read as gone
  // once it commits, never a key it no longer has.
  async row(table, circle, of) {
    await tx.query(`SELECT id FROM circle.circle WHERE id = $1 FOR NO KEY UPDATE`, [circle])
    const held = none()
    if (table === 'shown') {
      const { rows } = await tx.query<EvolvedGroup>(`SELECT id, name, position FROM circle.feature_group WHERE id = $1 FOR KEY SHARE`, [of])
      for (const g of rows) {
        held.groups.set(g.id, g)
      }
    }
    if (table === 'hidden') {
      const { rows } = await tx.query<EvolvedFeature>(`SELECT feat, "group", position FROM circle.feature WHERE feat = $1 FOR KEY SHARE`, [of])
      for (const f of rows) {
        held.features.set(f.feat, f)
      }
    }
    const { table: t, of: column } = kinds[table]
    const { rows: read } = await tx.query<{ c: EvolvedCircle | null; there: boolean } & By>(
      `SELECT ${circled}, EXISTS (SELECT FROM ${t} r WHERE r.circle = $1 AND r.${column} = $2) AS there, ${by}`,
      [circle, of],
    )
    const { c, there, actor, today } = read[0]
    if (c) {
      held.circles.set(c.id, c)
    }
    if (there) {
      const at = key(circle, of)
      if (table === 'shown') {
        held.shown.set(at, { circle, group: of })
      } else {
        held[table].set(at, { circle, feat: of })
      }
    }
    return { held, by: { actor, today } }
  },

  async installs(names) {
    const { rows } = await tx.query<{ installs: { feat: string; retired: string | null }[]; named: string[]; grafts: string[] } & By>(
      `SELECT coalesce((SELECT json_agg(i ORDER BY i.feat) FROM (SELECT feat, to_char(retired, 'YYYY-MM-DD') AS retired FROM circle.installed_feat) i), '[]') AS installs,
         ARRAY(SELECT f FROM circle.named($1) f ORDER BY f) AS named,
         ARRAY(SELECT circle.joints(ARRAY(SELECT f FROM circle.named($1) f WHERE f IN (SELECT circle.live()) ORDER BY f))) AS grafts, ${by}`,
      [names],
    )
    const { installs, named, grafts, actor, today } = rows[0]
    const held = none()
    held.installs = new Map(installs.map((i) => [i.feat, i]))
    return { held, named, grafts, by: { actor, today } }
  },

  async uninstalled(names) {
    const { rows } = await tx.query<{ flaw: string | null }>(`SELECT circle.install_flaw($1, '{}') AS flaw`, [names])
    return rows[0]?.flaw ?? null
  },

  // No key lock: a row referring to a circle is still written meanwhile.
  async hold(circles) {
    await tx.query(`SELECT id FROM circle.circle WHERE id = ANY ($1) ORDER BY id FOR NO KEY UPDATE`, [circles])
  },
  // Under the row-level policies of whoever the connection reads as.
  async role(id) {
    const { rows } = await tx.query<EvolvedRole>(`SELECT id, circle, name, duty, holders FROM circle.role WHERE id = $1`, [id])
    const held = none()
    for (const r of rows) {
      held.roles.set(r.id, r)
    }
    return held
  },

  // A plain circle membership by its id, whatever its end, as evolve
  // holds it.
  async member(seat) {
    const { rows } = await tx.query<{ running: Record<string, unknown>[] } & By>(
      `SELECT coalesce((SELECT json_agg(r) FROM (
           SELECT s.id::float8 AS id, s.circle, s.person, s.role, to_char(s.since, 'YYYY-MM-DD') AS since, to_char(s.until, 'YYYY-MM-DD') AS until
           FROM circle.member s WHERE s.id = $1::bigint AND s.person IS NOT NULL AND s.role IS NULL) r), '[]') AS running, ${by}`,
      [seat],
    )
    const { running, actor, today } = rows[0]
    const held = none()
    for (const r of running) {
      held.members.set(Number(r.id), r as unknown as EvolvedMember)
    }
    return { held, by: { actor, today } }
  },

  // A person's seat is a membership or a tenure by the role it names; a
  // role's, its membership. The oldest running first, the one a seat ends.
  async seats(named, fresh) {
    const where = named.member === null
      ? `FROM circle.member s WHERE s.circle = $1::text AND s.role = $3::text AND s.person IS NULL AND $2::text IS NULL AND $5::text IS NULL`
      : named.role === null
        ? `FROM circle.member s WHERE s.circle = $1::text AND s.person = $2::text AND s.role IS NULL AND $3::text IS NULL AND $5::text IS NULL`
        : `FROM circle.tenure s WHERE s.circle = $1::text AND s.holder = $2::text AND s.role = $3::text AND s.held IS NOT DISTINCT FROM $5::text`
    const columns = named.member !== null && named.role !== null
      ? `s.id::float8 AS id, s.holder, s.role, s.circle, s.held`
      : `s.id::float8 AS id, s.circle, s.person, s.role`
    const { rows } = await tx.query<{ running: Record<string, unknown>[]; seat: number | null } & By>(
      `SELECT coalesce((SELECT json_agg(r ORDER BY r.id) FROM (
           SELECT ${columns}, to_char(s.since, 'YYYY-MM-DD') AS since, to_char(s.until, 'YYYY-MM-DD') AS until
           ${where} AND s.until IS NULL) r), '[]') AS running,
         CASE WHEN $4::boolean THEN nextval('circle.seat_id')::float8 END AS seat, ${by}`,
      [named.circle, named.member, named.role, fresh, named.held ?? null],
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


  // A circle or a role is made where its id is free, a role's checked
  // first (`circle.free`), and its terms amended only where they are
  // still as loaded, a circle's icon set whatever it was; a seat inserted
  // by the id its load reserved, and ended only where it still runs; the
  // layout, where evolve arranged it, laid as `circle.lay` lays it, every
  // circle's showing of a group and hiding of an item it drops dropped
  // with it; a circle's row set or cleared; a view inserted, a spec that
  // is no object as none; and a feat installed where none is, retired or
  // reinstated only where its install is still as loaded.
  async append(next, from) {
    for (const [id, c] of next.circles) {
      const was = from.circles.get(id)
      // The root, the one assembly, only by the founding, through circle's
      // own function, which makes it on an empty log alone.
      if (!was && c.assembly) {
        const { rows } = await tx.query<{ done: boolean }>(`SELECT circle.found_root($1, $2, $3, $4) AS done`, [id, c.name, c.purpose, c.procedure])
        if (!rows[0].done) {
          return false
        }
        continue
      }
      if (!was) {
        await tx.query(`INSERT INTO circle.circle (id, name, purpose) VALUES ($1, $2, $3)`, [id, c.name, c.purpose])
        continue
      }
      if (c.name !== was.name || c.purpose !== was.purpose || c.procedure !== was.procedure) {
        const { rowCount } = await tx.query(
          `UPDATE circle.circle SET name = $2, purpose = $3, procedure = $4 WHERE id = $1 AND name = $5 AND purpose = $6 AND procedure = $7`,
          [id, c.name, c.purpose, c.procedure, was.name, was.purpose, was.procedure],
        )
        if (rowCount !== 1) {
          return false
        }
      }
      if (c.icon !== was.icon && !(await tx.query('UPDATE circle.circle SET icon = $2 WHERE id = $1', [id, c.icon])).rowCount) {
        return false
      }
    }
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
      } else if (m.until !== was.until && !(await ended(tx, id, m.until, was.until))) {
        return false
      }
    }
    for (const [id, t] of next.tenures) {
      const was = from.tenures.get(id)
      // A tenure changes only by circle's own functions, which run as
      // their owner: the app role holds no insert or update on it.
      if (!was) {
        await tx.query(`SELECT circle.seat_tenure($1, $2, $3, $4, $5, $6::date)`, [id, t.holder, t.role, t.circle, t.held, t.since])
      } else if (t.until !== was.until) {
        const { rows } = await tx.query<{ done: boolean }>(`SELECT circle.end_tenure($1, $2::date) AS done`, [id, t.until])
        if (!rows[0].done) {
          return false
        }
      }
    }
    if (!same([...next.groups], [...from.groups]) || !same([...next.features], [...from.features]) || !same([...next.known], [...from.known])) {
      await laid(tx, next)
    }
    for (const table of ['shown', 'hidden', 'enabled'] as const) {
      const { table: t, of } = kinds[table]
      for (const [k, r] of from[table]) {
        if (!next[table].has(k)) {
          await tx.query(`DELETE FROM ${t} r WHERE r.circle = $1 AND r.${of} = $2`, [r.circle, 'group' in r ? r.group : r.feat])
        }
      }
      for (const [k, r] of next[table]) {
        if (!from[table].has(k)) {
          await tx.query(`INSERT INTO ${t} (circle, ${of}) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [r.circle, 'group' in r ? r.group : r.feat])
        }
      }
    }
    for (const [id, v] of next.views) {
      if (!from.views.has(id)) {
        await tx.query(
          `INSERT INTO circle.view (id, circle, collection, name, spec, published)
           SELECT $1::text, $2::text, $3::text, $4::text, $5::jsonb, $6::boolean WHERE jsonb_typeof($5::jsonb) = 'object'`,
          [id, v.circle, v.collection, v.name, JSON.stringify(v.spec ?? null), v.published],
        )
      }
    }
    for (const [feat, i] of next.installs) {
      const was = from.installs.get(feat)
      if (!was) {
        const { rowCount } = await tx.query(`INSERT INTO circle.installed_feat (feat) VALUES ($1) ON CONFLICT DO NOTHING`, [feat])
        if (rowCount !== 1) {
          return false
        }
      } else if (i.retired !== was.retired) {
        const { rowCount } = await tx.query(
          `UPDATE circle.installed_feat SET retired = $2 WHERE feat = $1 AND retired IS NOT DISTINCT FROM $3::date`,
          [feat, i.retired, was.retired],
        )
        if (rowCount !== 1) {
          return false
        }
      }
    }
    return true
  },
})

// Ends a membership on its day, only where its end is still as loaded:
// one still running, or one a slice's write ends sooner.
async function ended(tx: Db, id: number, until: string | null, was: string | null): Promise<boolean> {
  const { rowCount } = await tx.query(`UPDATE circle.member SET until = $2 WHERE id = $1 AND until IS NOT DISTINCT FROM $3::date`, [id, until, was])
  return rowCount === 1
}

// Lays the layout evolve arranged, as `circle.lay` does: each group named
// and placed and each menu item under its group in its place, by its id;
// a menu item it leaves out leaves the layout and every circle's hiding
// of it, a group every circle's showing of it; and the features it knows
// those it holds.
async function laid(tx: Db, s: Evolved): Promise<void> {
  const groups = [...s.groups.values()]
  const features = [...s.features.values()]
  const ids = groups.map((g) => g.id)
  const feats = features.map((f) => f.feat)
  await tx.query(
    `INSERT INTO circle.feature_group (id, name, position) SELECT * FROM unnest($1::text[], $2::text[], $3::int[])
     ON CONFLICT (id) DO UPDATE SET name = excluded.name, position = excluded.position`,
    [ids, groups.map((g) => g.name), groups.map((g) => g.position)],
  )
  await tx.query(
    `INSERT INTO circle.feature (feat, "group", position) SELECT * FROM unnest($1::text[], $2::text[], $3::int[])
     ON CONFLICT (feat) DO UPDATE SET "group" = excluded."group", position = excluded.position`,
    [feats, features.map((f) => f.group), features.map((f) => f.position)],
  )
  await tx.query(`DELETE FROM circle.hidden h WHERE h.feat <> ALL ($1::text[])`, [feats])
  await tx.query(`DELETE FROM circle.feature f WHERE f.feat <> ALL ($1::text[])`, [feats])
  await tx.query(`DELETE FROM circle.shown s WHERE s."group" <> ALL ($1::text[])`, [ids])
  await tx.query(`DELETE FROM circle.feature_group g WHERE g.id <> ALL ($1::text[])`, [ids])
  await tx.query(`DELETE FROM circle.known k WHERE k.feat <> ALL ($1::text[])`, [[...s.known]])
  await tx.query(`INSERT INTO circle.known (feat) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING`, [[...s.known]])
}
