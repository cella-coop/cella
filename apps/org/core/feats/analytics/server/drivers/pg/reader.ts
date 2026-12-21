import type { Analytics, Disclosure, Reader } from '../../../shared/models/report.ts'

// What the port asks of the reader's connection: the server's, which
// reads as the signed-in person.
export interface Asked {
  query<R = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: R[] }>
}

// The reader of `db` and, for each view, the owning circles their mandates
// open its rows in: those `circle.reads` names for the feats its schema is
// of, the row-level policies' own test; for each feat that names powers
// reading its rows, the circles those of the reader's cover, which open a
// counted view's contributions; for each feat that plugs a socket, the
// circles they read its records in by the same test, which open a view
// read by each row's feat; and open books' disclosure rule on the
// verdict date, its values for every view and each view's, null where no
// rule stands, and the people whose own figures keep each feat's floor
// under it (`circle_person.floored`), which stay in the server.
const READER = `
  SELECT cella.reader() AS person,
         (SELECT coalesce(jsonb_object_agg(v, to_jsonb(circle.reads(string_to_array(split_part(v, '.', 1), '_')))), '{}')
          FROM unnest($1::text[]) v) AS circles,
         (SELECT coalesce(jsonb_object_agg(g.what, to_jsonb(cella.circles(g.what))), '{}')
          FROM (SELECT DISTINCT r.what FROM cella.reading r WHERE r.key IS NULL) g) AS opens,
         (SELECT coalesce(jsonb_object_agg(g.owner, to_jsonb(circle.reads(ARRAY[g.owner]))), '{}')
          FROM (SELECT DISTINCT p.owner FROM cella.plug p) g) AS reads,
         (SELECT jsonb_build_object(
                   'every', CASE WHEN d.contributors IS NOT NULL THEN jsonb_build_object('contributors', d.contributors, 'largest', d.largest, 'two', d.two) END,
                   'views', (SELECT coalesce(jsonb_object_agg(v.view, jsonb_build_object('contributors', v.contributors, 'largest', v.largest, 'two', v.two)), '{}')
                             FROM circle.disclosed_views(cella.verdict_date()) v))
          FROM circle.disclosed(cella.verdict_date()) d) AS disclosure,
         (SELECT coalesce(jsonb_agg(f ORDER BY f), '[]') FROM circle_person.floored(cella.verdict_date()) f) AS floored`

type Said = { contributors: number | string; largest: number | string; two: number | string }

const values = (d: Said): Disclosure => ({ contributors: Number(d.contributors), largest: Number(d.largest), two: Number(d.two) })

export async function reader(db: Asked, views: string[]): Promise<Reader> {
  const { rows } = await db.query<Omit<Reader, 'disclosure'> & { disclosure: { every: Said | null; views: Record<string, Said> } | null }>(READER, [[...new Set(views)]])
  const r = rows[0]
  return {
    ...r,
    disclosure: r.disclosure
      ? { every: r.disclosure.every ? values(r.disclosure.every) : null, views: Object.fromEntries(Object.entries(r.disclosure.views).map(([v, d]) => [v, values(d)])) }
      : null,
  }
}

// The port as the reader of `db` reads it: each run names them, the
// circles they read each of its views in, asked of Postgres as them, so a
// scoped view reads only the rows the app would show them, and what opens
// a counted view's cells to them, so it reads only those it may.
export function scoped(port: Analytics, db: Asked): Analytics {
  return {
    catalog: () => port.catalog(),
    run: async (report) => port.run({ ...report, reader: await reader(db, Object.values(report.from ?? {})) }),
  }
}
