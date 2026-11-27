import type { Db } from './index.ts'

// A collection's rows as one SQL select, as the acting member sees them:
// the reader is `cella.reader()`, and the row-level policies decide the
// rest. `sql` selects `id`, as text, and each field under the key of the
// column that shows it, already as the column shows it, since conditions,
// the text filter and a group read the field in SQL; `order` is the order
// it lists in, an ORDER BY over the columns `sql` selects. The read adds
// four fields no slice selects, from the log: `created`, `updated`,
// `created_by` and `updated_by`.
export interface Read {
  sql: string
  order: string
}

// An order by a numbered id, `je-0041`, by its number: its length first,
// so `je-10000` follows `je-9999`, which as text it precedes. The ids it
// orders share their prefix, or an order before it parts those that do
// not, as a motion's day parts its year's.
export const numbered = (id: string, dir: 'ASC' | 'DESC' = 'ASC') => `length(${id}) ${dir}, ${id} ${dir}`

// What one collection's rows are read from: its owner's select and those
// of the extensions that add rows of their own, in that order, and each
// extension's select of `id` and the fields it adds to that row; and the
// circle the member lensed the coop on, if any, which keeps only the
// rows a select says that circle owns, under `circle`; and its scope,
// conditions every read of it keeps to whatever else it asks, as a
// record's tab lists only the rows of a collection that name the record.
// `shown` are the selects of the extensions whose fields a page only
// shows, none of them kept, ordered or counted by: joined to the rows a
// page draws alone, once they are kept, ordered and cut, never to every
// row, and never by a read that draws none. `valued`, where the owner's
// records carry custom fields a read keeps, orders or counts by, makes
// the SQL of an owner's row's custom values from the SQL of its JSON, an
// object merged over it: run on each row the owner's select returned as
// the reader, so it reads behind the row's own read.
export interface Source {
  rows: Read[]
  fields: string[]
  shown?: string[]
  valued?: (row: string) => string
  lens?: string | null
  scope?: Condition[]
}

// A condition on a row, as a view holds one: a field among some of its
// values, whatever its type, the value the row holds under its key as
// text, or a date within the month or the year of the scope's day,
// `cella.verdict_date()`; or, as a calendar keeps the rows it places, a
// date on one of the days from `from` to `to`.
export type Condition =
  | { field: string; is: string[] }
  | { field: string; within: 'month' | 'year' }
  | { field: string; from: string; to: string }

// An order a view puts the rows in: by one field, ascending or descending.
export interface Sort {
  field: string
  dir: 'asc' | 'desc'
}

// How a view groups its rows: by one field's value, a date's by its
// month (`month`), `YYYY-MM`, its `values` first in the order given, as a
// board's columns take them, any other after them as it orders, the way
// `dir` says, as the view's sort runs, and a row with none last.
export interface Group {
  field: string
  values: string[]
  month?: boolean
  dir?: 'asc' | 'desc'
}

// A row's group under `group`, as text, the empty one where it has none.
const grouped = (st: Statement, group: Group) => {
  const value = `coalesce(row->>${st.p(group.field)}, '')`
  return group.month ? `left(${value}, 7)` : value
}

// Which rows a read keeps: those meeting every condition and, where there
// is a text filter, holding it in one of `keys`, case aside; and the
// order it reads them in, by its group, then its sort, then the
// collection's own tiebreak, `then`, where it names them.
export interface Keep {
  where: Condition[]
  q?: { text: string; keys: string[] }
  sort?: Sort
  then?: Sort
  group?: Group
}

// One statement's text and its parameters, as they are added.
class Statement {
  params: unknown[] = []
  p(v: unknown): string {
    this.params.push(v)
    return `$${this.params.length}`
  }
}

// The four fields the read adds to every row from the log, which no slice
// selects: the dates and actors of the first and the latest settled
// entries about it.
export const logged = ['created', 'updated', 'created_by', 'updated_by'] as const

// Whether a read asks after one of the logged fields over every row, by a
// scope's condition, a condition, the text filter, a sort, a group, a
// board's lanes or a value, so each row carries them before it is kept,
// ordered or counted; else a page joins them to the rows it draws alone,
// and a key's values read them beside the rows, never merged into each.
const loggedKey = (k: string) => (logged as readonly string[]).includes(k)
const asking = (keys: string[]) => keys.some(loggedKey)
// A source's scope's fields, and a keep's: what a caller composing its
// own, leaner source reads to learn which extensions it must still join,
// never past what the scope or the keep itself names.
export const scoping = (s: Source) => (s.scope ?? []).map((c) => c.field)
export const named = (k: Keep) => [...k.where.map((c) => c.field), ...(k.q?.text.trim() ? k.q.keys : []), ...(k.sort ? [k.sort.field] : []), ...(k.then ? [k.then.field] : []), ...(k.group ? [k.group.field] : [])]

// A row's logged fields, from `cella.made` over the ids of `rows`, a
// relation of `row`s: what the log holds of the rows read, so only of
// rows the reader reads. `m` is null where no entry names the row. The
// ids go as they come, since `cella.made` reads each once however often
// it is named, and sorting them apart would cost more than it saves.
const making = (rows: string) => `cella.made((SELECT array_agg(row->>'id') FILTER (WHERE row ? 'id') FROM ${rows}))`
// Only the four: how an imported record's author is known and who
// imported it are a record's page's, never a collection row's.
const dated = `coalesce(jsonb_strip_nulls(to_jsonb(m) - ARRAY['id', 'authored', 'imported_by', 'imported']), '{}')`

// The logged fields of the records some ids name, by id, as a record's
// page shows them: for a record the reader already read, since what the
// log holds of it is every reader's. An id no settled entry names has
// none. An imported record says, besides, how its author is known,
// `authored`, and who imported it and when, `imported_by` and `imported`.
export type Made = {
  created: string | null
  updated: string | null
  created_by: string | null
  updated_by: string | null
  authored: 'known' | 'inferred' | 'unknown' | null
  imported_by: string | null
  imported: string | null
}
export async function made(db: Db, ids: string[]): Promise<Record<string, Made>> {
  const { rows } = await db.query<Made & { id: string }>(
    'SELECT id, created::text AS created, updated::text AS updated, created_by, updated_by, authored, imported_by, imported::text AS imported FROM cella.made($1::text[])',
    [ids],
  )
  return Object.fromEntries(rows.map(({ id, ...m }) => [id, m]))
}

// The rows as `r(src, at, row)`: each source's rows in its order, `row`
// the JSON of the owner's fields with every extension's merged over it,
// one join per extension, so the collection is one statement. Under a
// lens, a select's rows are those whose `circle` is the lens's; a select
// that names no owning circle, and a row that names none, are kept. Where
// the read asks after the logged fields over every row (`every`), each
// row holds them under its own, which win; else a page joins them to the
// rows it draws alone. `o` and `r` name the two CTEs this builds; a
// statement reading several sources at once, as `tallied` does, gives
// each source its own pair, so one holds every source without their
// names colliding. `at` is each source's rows numbered in its order,
// which only a page, a board's lanes or a group's own tiebreak reads;
// where nothing after this reads it (`ordering`), as a count or a value
// never does, it is left `0` so the source's own sort, which can cost as
// much as the rows it orders, is never run for nothing.

// Whether each of a source's selects names the circle that owns its rows,
// asked of the database once per select and kept: where it does, the
// circle the member is in is a condition on that column, which Postgres
// pushes into the select and estimates from the table's statistics, where
// a test of each row's JSON is one it cannot see into, guesses keeps
// almost nothing, and so joins the extensions row by row. No lens, none.
const owns = new Map<string, boolean>()
async function owners(db: Db, s: Source): Promise<boolean[]> {
  if (!s.lens) {
    return s.rows.map(() => false)
  }
  return Promise.all(
    s.rows.map(async (rd) => {
      if (!owns.has(rd.sql)) {
        owns.set(rd.sql, (await db.query<{ owns: boolean }>(`SELECT ${owning(rd)} AS owns`)).rows[0]?.owns ?? false)
      }
      return owns.get(rd.sql)!
    }),
  )
}
function rows(st: Statement, s: Source, owned: boolean[], every = false, o = 'o', r = 'r', ordering = true): string {
  const lens = s.lens && owned.some(Boolean) ? st.p(s.lens) : null
  const lensed = (i: number) => (lens && owned[i] ? ` WHERE (x.circle IS NULL OR x.circle::text = ${lens})` : '')
  const from = s.rows.length
    ? s.rows
        .map((rd, i) => `SELECT ${i} AS src, ${ordering ? `row_number() OVER (ORDER BY ${rd.order})` : '0::bigint'} AS at, to_jsonb(x) AS row FROM (${rd.sql}) x${lensed(i)}`)
        .join('\n  UNION ALL\n  ')
    : `SELECT 0 AS src, 0::bigint AS at, NULL::jsonb AS row WHERE false`
  // The owner's rows' custom values, merged last, under their fields' ids;
  // an extension's rows are records of its own, which carry none.
  const custom = s.valued ? [`CASE WHEN ${o}.src = 0 THEN coalesce(${s.valued(`${o}.row`)}, '{}') ELSE '{}' END`] : []
  const merged = [...(every ? [dated] : []), `${o}.row`, ...s.fields.map((_, i) => `coalesce(to_jsonb(e${i}) - 'id', '{}')`), ...custom].join(' || ')
  const joins = [...(every ? [`LEFT JOIN ${making(o)} m ON m.id = ${o}.row->>'id'`] : []), ...s.fields.map((_, i) => `LEFT JOIN ${r}e${i} e${i} ON e${i}.id::text = ${o}.row->>'id'`)].join('\n  ')
  const merging = `SELECT ${o}.src, ${o}.at, ${merged} AS row FROM ${o}\n  ${joins}`
  // A scope's conditions test the merged row, as an extension's field
  // may be what names the record.
  const scoped = s.scope?.length ? `SELECT * FROM (\n  ${merging}\n  ) s WHERE ${s.scope.map((c) => condition(st, c)).join(' AND ')}` : merging
  // Each extension is read once, as a CTE of its own, whatever Postgres
  // guesses of the rows it extends: joined as a subquery, a guess of one
  // row where there are ten reads it again for each, and a link table's
  // `ends` policy, an EXISTS per end for each of its rows, makes every
  // reading cost the whole table's.
  const extensions = s.fields.map((f, i) => `${r}e${i} AS MATERIALIZED (\n  ${f}\n), `).join('')
  // The owner's rows are built once too, each as its JSON: an extension
  // joined by the id that JSON holds then reads it, where Postgres
  // inlining them builds a row's JSON again for every extension row a
  // nested loop tries it against, as a link table read through
  // `circle.linked`, which it guesses at a thousand rows, makes it try.
  return `WITH ${extensions}${o} AS MATERIALIZED (\n  ${from}\n), ${r} AS MATERIALIZED (\n  ${scoped}\n)`
}

// The SQL test of one condition; a field's value is as the row holds it
// under its key, the empty text where it has none.
function condition(st: Statement, c: Condition): string {
  if ('is' in c) {
    return `coalesce(row->>${st.p(c.field)}, '') = ANY(${st.p(c.is)}::text[])`
  }
  if ('from' in c) {
    return `left(row->>${st.p(c.field)}, 10) BETWEEN ${st.p(c.from)} AND ${st.p(c.to)}`
  }
  const n = c.within === 'month' ? 7 : 4
  return `left(row->>${st.p(c.field)}, ${n}) = left(cella.verdict_date()::text, ${n})`
}

function kept(st: Statement, k: Keep): string {
  const all = k.where.map((c) => condition(st, c))
  if (k.q?.text.trim() && k.q.keys.length) {
    all.push(`EXISTS (SELECT 1 FROM unnest(${st.p(k.q.keys)}::text[]) k WHERE strpos(lower(row->>k), lower(${st.p(k.q.text.trim())})) > 0)`)
  }
  return all.length ? all.join(' AND ') : 'true'
}

// The order the rows are read in: a group's field first, its values in
// the order given, any other after them, a row with none last; then a
// sort's field, by the value the row holds under its key as JSON orders
// it, a number as a number and a date, `YYYY-MM-DD`, as its text, a row
// with none last either way; then the tiebreak a collection declares, as
// the inbox's since; then the collection's own order, which breaks
// what ties remain.
function sorting(st: Statement, sort: Sort | undefined, group: Group | undefined, then?: Sort): string {
  const by: string[] = []
  if (group) {
    const value = grouped(st, group)
    const given = `array_position(${st.p(group.values)}::text[], ${value})`
    by.push(`${value} = ''`, `${given} IS NULL`, given, `${value}${group.dir === 'desc' ? ' DESC' : ''}`)
  }
  for (const s of [sort, then]) {
    if (s) {
      by.push(`nullif(nullif(row->${st.p(s.field)}, 'null'::jsonb), '""'::jsonb) ${s.dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST`)
    }
  }
  return [...by, 'src, at'].join(', ')
}

// How a board reads its rows: lane by lane, a lane being one value of
// each of `by`'s fields (a swimlane's, then a column's, or a column's
// alone), at most `limit` of each lane's rows in the read's order, or as
// many as `more` asks of it, a count under the lane's values as a path,
// `{ doing: 50 }` or `{ web: { doing: 50 } }`; a row with no value for a
// field falls under the empty one. The read answers how many rows each
// lane holds across every page (`cells`), nested the same way.
export interface Lanes {
  by: string[]
  limit: number
  more?: Cells
}

// How many rows each lane holds, under its values as a path.
export type Cells = { [value: string]: number | Cells }

// A lane's value of one of its fields, as text, the empty one for none.
const laned = (st: Statement, field: string) => `coalesce(row->>${st.p(field)}, '')`

// What a page of a collection asks of its rows: those `keep` keeps, in
// its sort's order, else the collection's, `limit` of them after the first `offset` (all
// of them with no limit); how many each of `counts` keeps; and each of
// `values`' keys' values, sorted, the empty one left out, the choices an
// enumeration's editor offers; and `few`'s keys' values so, each over
// the rows its `keep` keeps but for its conditions on that key, and each
// where they number at most `most`, else none, the values a view's Filter
// offers a field by. Where `keep` groups the rows, it answers too how
// many of them each value holds across every page, a row with none
// under the empty value; where `lanes` bounds them, it reads them lane
// by lane instead of by `limit` and `offset`, with how many each lane
// holds. Each part is left out where it is not
// asked. Under a lens, it answers too whether the lens leaves the rows
// whole, as it does where no select names the circle that owns its rows.
export interface Asked {
  keep?: Keep
  limit?: number
  offset?: number
  lanes?: Lanes
  counts?: Keep[]
  values?: string[]
  few?: { keys: string[]; most: number; keep?: Keep }
}

// The keys asked values of, each with the most it is answered with (none
// for no bound) and the rows they are read over: `values`' over every
// row, and `few`'s over the rows its keep keeps without its conditions on
// the key, those it has none on read together.
function asked(a: Asked): { keys: string[]; most: number | null; keep?: Keep }[] {
  const few = a.few
  const on = new Set(few?.keep?.where.map((c) => c.field) ?? [])
  const without = (k: string) => few?.keep && { ...few.keep, where: few.keep.where.filter((c) => c.field !== k) }
  const free = few?.keys.filter((k) => !on.has(k)) ?? []
  return [
    ...(a.values?.length ? [{ keys: a.values, most: null }] : []),
    ...(few && free.length ? [{ keys: free, most: few.most, keep: few.keep }] : []),
    ...(few?.keys.filter((k) => on.has(k)).map((k) => ({ keys: [k], most: few.most, keep: without(k) })) ?? []),
  ]
}

// The rows a page draws, `drawn`, with the fields of the extensions it
// only shows merged over each, one join per extension, as `rows` merges
// the others over every row.
function showing(drawn: string, shown: string[]): string {
  if (!shown.length) {
    return drawn
  }
  const merged = ['d.row', ...shown.map((_, i) => `coalesce(to_jsonb(x${i}) - 'id', '{}')`)].join(' || ')
  const joins = shown.map((f, i) => `LEFT JOIN (${f}) x${i} ON x${i}.id::text = d.row->>'id'`).join('\n  ')
  return `SELECT d.src, d.at, ${merged} AS row FROM (${drawn}) d\n  ${joins}`
}

// What a page asks, read in one statement over the rows composed once.
export async function read(
  db: Db,
  s: Source,
  a: Asked,
): Promise<{ rows: { id: string }[]; counts: number[]; values: Record<string, string[]>; groups: Record<string, number>; cells: Cells; whole: boolean }> {
  const owned = await owners(db, s)
  const { text, values, keys } = composing(s, a, owned)
  const found = text
    ? (
        await db.query<{ rows?: { id: string }[]; counts?: number[]; values?: Record<string, string[]>; groups?: Record<string, number>; cells?: (string | number)[][]; whole?: boolean }>(
          text,
          values,
        )
      ).rows[0]
    : undefined
  return {
    rows: found?.rows ?? [],
    counts: found?.counts ?? [],
    values: { ...Object.fromEntries(keys.map((k) => [k, []])), ...found?.values },
    groups: found?.groups ?? {},
    cells: nest(found?.cells ?? []),
    whole: found?.whole ?? false,
  }
}

// The one statement `read` runs for what a page asks, its text and its
// parameters, none where it asks nothing: what a test explains to see
// how many rows each part of it reads.
export const composed = async (db: Db, s: Source, a: Asked) => {
  const { text, values } = composing(s, a, await owners(db, s))
  return { text, values }
}

function composing(s: Source, a: Asked, owned: boolean[]): { text: string; values: unknown[]; keys: string[] } {
  const st = new Statement()
  const ctes: string[] = []
  const parts: string[] = []
  const every = asking([...scoping(s), ...(a.keep ? named(a.keep) : []), ...(a.lanes?.by ?? []), ...(a.counts ?? []).flatMap(named), ...(a.few?.keep ? named(a.few.keep) : [])])
  // Only a page, a board's lanes or a group's own tiebreak ever reads a
  // source's rows in its order (`at`); a count, a value or `few` never
  // sorts by it, so where `keep` asks for none of them, the source's own
  // sort, which can cost as much as the rows it orders, is skipped.
  const ordering = !!a.keep
  if (a.keep) {
    const order = sorting(st, a.keep.sort, a.keep.group, a.keep.then)
    const where = kept(st, a.keep)
    const bounds = `${a.limit === undefined ? '' : ` LIMIT ${st.p(a.limit)}`}${a.offset ? ` OFFSET ${st.p(a.offset)}` : ''}`
    // A board's lanes each take their first rows in the read's order,
    // numbered within the lane, as many as the lane is asked for.
    const by = a.lanes?.by.map((f) => laned(st, f)) ?? []
    const cut = a.lanes
      ? `SELECT src, at, row FROM (SELECT src, at, row, row_number() OVER (PARTITION BY ${by.join(', ')} ORDER BY ${order}) AS nth FROM r WHERE ${where}) w WHERE nth <= coalesce((${st.p(JSON.stringify(a.lanes.more ?? {}))}::jsonb #>> ARRAY[${by.join(', ')}])::int, ${st.p(a.lanes.limit)}) ORDER BY ${order}`
      : `SELECT src, at, row FROM r WHERE ${where} ORDER BY ${order}${bounds}`
    // The rows drawn, kept, ordered and cut over every row, and only then
    // given the fields of the extensions the page only shows.
    ctes.push(`drawn AS MATERIALIZED (\n  ${showing(cut, s.shown ?? [])}\n)`)
    parts.push(
      every
        ? `(SELECT coalesce(json_agg(row ORDER BY ${order}), '[]') FROM drawn) AS rows`
        : `(SELECT coalesce(json_agg(${dated} || p.row ORDER BY ${order}), '[]') FROM drawn p LEFT JOIN ${making('drawn')} m ON m.id = p.row->>'id') AS rows`,
    )
    if (a.keep.group) {
      const value = grouped(st, a.keep.group)
      parts.push(`(SELECT coalesce(json_object_agg(g, n), '{}') FROM (SELECT ${value} AS g, count(*) AS n FROM r WHERE ${where} GROUP BY 1) c) AS groups`)
    }
    if (a.lanes) {
      const gs = by.map((_, i) => `g${i}`)
      parts.push(
        `(SELECT coalesce(json_agg(json_build_array(${gs.join(', ')}, n)), '[]') FROM (SELECT ${by.map((b, i) => `${b} AS ${gs[i]}`).join(', ')}, count(*) AS n FROM r WHERE ${where} GROUP BY ${gs.join(', ')}) c) AS cells`,
      )
    }
  }
  if (a.counts?.length) {
    parts.push(`(SELECT json_build_array(${a.counts.map((k) => `count(*) FILTER (WHERE ${kept(st, k)})`).join(', ')}) FROM r) AS counts`)
  }
  // Each key's values: its distinct ones first, by hashing each key and
  // value once, then sorted into one list a key, cut where they number
  // more than its most. Where the rows do not carry the logged fields, a
  // logged key's values are read beside them, from `cella.made` over the
  // rows read once (`lg`), a row's own field of the same key winning, as
  // it does where the rows carry them.
  const sets = asked(a).flatMap((v) => (every ? [v] : [{ ...v, keys: v.keys.filter((k) => !loggedKey(k)) }, { ...v, keys: v.keys.filter(loggedKey), beside: true }])).filter((v) => v.keys.length)
  const keys = sets.flatMap((v) => v.keys)
  const beside = sets.some((v) => 'beside' in v)
  if (sets.length) {
    const each = sets.map((v) => {
      const from = 'beside' in v ? `r LEFT JOIN lg m ON m.id = r.row->>'id'` : 'r'
      const value = 'beside' in v ? `CASE WHEN r.row ? k THEN r.row->>k ELSE to_jsonb(m)->>k END` : 'row->>k'
      const distinct = `SELECT k, v FROM ${from}, unnest(${st.p(v.keys)}::text[]) u(k), LATERAL (SELECT ${value} AS v) x WHERE v <> '' AND ${v.keep ? kept(st, v.keep) : 'true'} GROUP BY k, v`
      return `SELECT k, array_agg(v ORDER BY v) AS vs FROM (${distinct}) d GROUP BY k${v.most === null ? '' : ` HAVING count(*) <= ${st.p(v.most)}`}`
    })
    parts.push(`(SELECT coalesce(json_object_agg(k, vs), '{}') FROM (${each.join(' UNION ALL ')}) g) AS values`)
  }
  if (parts.length && s.lens) {
    parts.push(`NOT (${['false', ...s.rows.map(owning)].join(' OR ')}) AS whole`)
  }
  if (beside) {
    ctes.push(`lg AS MATERIALIZED (SELECT * FROM ${making('r')})`)
  }
  const text = parts.length ? `${rows(st, s, owned, every, 'o', 'r', ordering)}${ctes.map((c) => `, ${c}`).join('')}\nSELECT ${parts.join(',\n  ')}` : ''
  return { text, values: st.params, keys }
}

// Each lane's count, read as its values then its count, put under its
// values as a path.
function nest(flat: (string | number)[][]): Cells {
  const cells: Cells = {}
  for (const line of flat) {
    const path = line.slice(0, -1).map(String)
    let at = cells
    for (const v of path.slice(0, -1)) {
      const next = at[v]
      at = typeof next === 'object' ? next : (at[v] = {})
    }
    at[path.at(-1) ?? ''] = Number(line.at(-1))
  }
  return cells
}

// Whether a select names the circle that owns its rows, `circle`: its
// columns read over no row of it, one row of nulls under their keys.
const owning = (r: Read) =>
  `coalesce((SELECT to_jsonb(z) ? 'circle' FROM (SELECT x.* FROM (VALUES (1)) one LEFT JOIN (${r.sql}) x ON false) z), false)`

// The rows a read keeps, in its sort's order, else the collection's, `limit` of them after
// the first `offset`; no limit reads them all.
export const page = async (db: Db, s: Source, keep: Keep, limit?: number, offset = 0) => (await read(db, s, { keep, limit, offset })).rows

// How many rows each of `keeps` keeps.
export const counts = async (db: Db, s: Source, keeps: Keep[]) => (await read(db, s, { counts: keeps })).counts

// Each of `many` sources' rows meeting its own `where`, tallied together
// in one statement, one round trip, where `counts` above would read one
// source at a time: a record's page's Related jumps, one count per
// collection that may name it, read as one grouped query instead of one
// query per collection. Each source's rows are built exactly as a single
// count's are (`rows`, above), under its own pair of names so the one
// statement holds every source without their names colliding; so a count
// here is permissioned exactly as `counts` permissions a single one,
// through the same lensed, scoped rows, never a raw query past them.
export async function tallied(db: Db, many: { key: string; s: Source; where: Condition[] }[]): Promise<Record<string, number>> {
  if (!many.length) {
    return {}
  }
  const owned = await Promise.all(many.map((m) => owners(db, m.s)))
  const st = new Statement()
  const ctes: string[] = []
  const cols: string[] = []
  many.forEach((m, i) => {
    const o = `o${i}`
    const r = `r${i}`
    const every = asking([...scoping(m.s), ...m.where.map((c) => c.field)])
    // `rows` returns its own leading `WITH `, which only the first source
    // keeps; the rest join it as one more pair of CTEs in the same clause.
    // A tally never orders its rows, only counts them, so each source's
    // own sort is skipped (`ordering` false).
    ctes.push(rows(st, m.s, owned[i]!, every, o, r, false).replace(/^WITH /, ''))
    const where = m.where.length ? m.where.map((c) => condition(st, c)).join(' AND ') : 'true'
    cols.push(`(SELECT count(*) FROM ${r} WHERE ${where}) AS c${i}`)
  })
  const { rows: found } = await db.query<Record<string, string>>(`WITH ${ctes.join(',\n  ')}\nSELECT ${cols.join(',\n  ')}`, st.params)
  const row = found[0] ?? {}
  return Object.fromEntries(many.map((m, i) => [m.key, Number(row[`c${i}`] ?? 0)]))
}

// Each of `keys`' values over the rows.
export const values = async (db: Db, s: Source, keys: string[]) => (await read(db, s, { values: keys })).values

// The field the rows are ordered by first, and which way: where one select
// reads them and its order leads with a field it selects by name, or with
// an id by its number, as `numbered` orders one. None where another
// expression leads, or where extensions' rows follow the owner's.
export function ordered(s: Source): { key: string; dir: 'ascending' | 'descending' } | null {
  const lead = s.rows.length === 1 ? /^\s*(?:length\(([a-z_][a-z0-9_]*)\)|"?([a-z_][a-z0-9_]*)"?)(?:\s+(asc|desc))?\s*(?:,|$)/i.exec(s.rows[0].order) : null
  return lead ? { key: lead[1] ?? lead[2], dir: lead[3]?.toLowerCase() === 'desc' ? 'descending' : 'ascending' } : null
}

// The scope's day, as the notary dates a verdict (`cella.verdict_date()`,
// in the scope's timezone): what a page calls today.
export async function today(db: Db): Promise<string> {
  const { rows: found } = await db.query<{ day: string }>('SELECT cella.verdict_date()::text AS day')
  return found[0]?.day ?? ''
}

// A text from code as a SQL literal, for a select that maps its codes to
// the labels a column shows.
export const literal = (text: string) => `'${text.replaceAll("'", "''")}'`
