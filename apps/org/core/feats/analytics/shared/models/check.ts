import { MAX_ROWS, type Audience, type Catalog, type Column, type Disclosure, type Filter, type Reader, type Report, type Rule, type Type, type Value } from './report.ts'

// A report the port refuses, with every reason it found.
export class Invalid extends Error {
  readonly reasons: string[]

  constructor(reasons: string[]) {
    super(`invalid report: ${reasons.join('; ')}`)
    this.reasons = reasons
  }
}

// What a column's type lets a report do with it: a number sums and
// compares, a text, a date and a flag compare, a document or a list is
// only shown.
type Kind = 'number' | 'text' | 'boolean' | 'date' | 'shown'

const kinds: Record<Type, Kind> = {
  bigint: 'number',
  integer: 'number',
  smallint: 'number',
  numeric: 'number',
  text: 'text',
  boolean: 'boolean',
  date: 'date',
  'timestamp with time zone': 'date',
  jsonb: 'shown',
  'text[]': 'shown',
}

const NAME = /^[a-z][a-z0-9_]*$/
const DATE = /^\d{4}-\d{2}-\d{2}([T ][0-9:.]+(Z|[+-]\d{2}(:?\d{2})?)?)?$/
const MAX_IN = 1000

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`

// Every reason the catalog refuses a report, none when it may run; a
// `saved` definition, which whoever runs it reads for, names no reader.
export function check(report: Report, catalog: Catalog, saved = false): string[] {
  const reasons: string[] = []
  const views = Object.entries(report.from ?? {})
  if (!views.length) {
    reasons.push('a report reads at least one view')
  }
  for (const [as, view] of views) {
    if (!NAME.test(as)) {
      reasons.push(`${as}: a view's name in a report is lowercase letters, digits and _`)
    }
    if (!Object.hasOwn(catalog, view)) {
      reasons.push(`${view} is no view the slices publish`)
    } else if (catalog[view].audience.kind === 'contributions') {
      reasons.push(`${view} is the contributions to ${(catalog[view].audience as { of: string }).of}, which only the port reads, to withhold a cell`)
    }
  }
  const personal = new Set(report.personal ?? [])
  const touched = new Set<string>()
  // The column a field names, or a reason it names none.
  const column = (field: string, use: string): Column | null => {
    const at = field.indexOf('.')
    const as = field.slice(0, at)
    const view = at > 0 ? report.from[as] : undefined
    if (!view || !Object.hasOwn(report.from, as)) {
      reasons.push(`${use} ${field}: no view of the report is named ${at > 0 ? as : field}`)
      return null
    }
    const columns = catalog[view]?.columns
    if (!columns) {
      return null
    }
    const name = field.slice(at + 1)
    if (!Object.hasOwn(columns, name)) {
      reasons.push(`${use} ${field}: ${view} shares no column ${name}`)
      return null
    }
    touched.add(field)
    return columns[name]
  }

  // How the views meet: each after the first joins one before it, on
  // fields of one kind, and none is read as a cross product.
  for (const pair of report.join ?? []) {
    if (!Array.isArray(pair) || pair.length !== 2) {
      reasons.push('a join is a pair of fields')
      continue
    }
    const [a, b] = pair
    const ca = column(a, 'join')
    const cb = column(b, 'join')
    const va = a.split('.')[0]
    const vb = b.split('.')[0]
    if (va === vb) {
      reasons.push(`join ${a} = ${b}: a join meets two views, not one with itself`)
      continue
    }
    if (ca && cb) {
      if (kinds[ca.type] === 'shown' || kinds[cb.type] === 'shown') {
        reasons.push(`join ${a} = ${b}: a ${kinds[ca.type] === 'shown' ? ca.type : cb.type} is only shown, never joined on`)
      } else if (kinds[ca.type] !== kinds[cb.type]) {
        reasons.push(`join ${a} = ${b}: ${ca.type} and ${cb.type} are not one kind`)
      }
    }
  }
  const order = views.map(([as]) => as)
  for (const as of report.outer ?? []) {
    if (!order.slice(1).includes(as)) {
      reasons.push(`outer ${as}: names no view of the report after the first`)
    }
  }
  for (const [i, as] of order.entries()) {
    const before = new Set(order.slice(0, i))
    const meets = (report.join ?? []).some(
      (p) => Array.isArray(p) && p.length === 2 && ((p[0].startsWith(`${as}.`) && before.has(p[1].split('.')[0])) || (p[1].startsWith(`${as}.`) && before.has(p[0].split('.')[0]))),
    )
    if (i > 0 && !meets && Object.hasOwn(catalog, report.from[as])) {
      reasons.push(`${as} (${report.from[as]}) joins no view before it: a report never reads a cross product`)
    }
  }

  // What each row shows.
  const fields = report.fields ?? []
  const measures = Object.entries(report.measures ?? {})
  if (!fields.length && !measures.length) {
    reasons.push('a report shows at least one field or measure')
  }
  if (new Set(fields).size !== fields.length) {
    reasons.push('a field is shown once')
  }
  for (const field of fields) {
    column(field, 'field')
  }
  for (const [name, m] of measures) {
    if (!NAME.test(name)) {
      reasons.push(`${name}: a measure's name is lowercase letters, digits and _`)
    }
    if (!['sum', 'count', 'min', 'max', 'avg'].includes(m?.fn)) {
      reasons.push(`measure ${name}: ${m?.fn} is no measure (sum, count, min, max, avg)`)
      continue
    }
    if (m.of === undefined) {
      if (m.fn !== 'count') {
        reasons.push(`measure ${name}: ${m.fn} measures a field`)
      }
      continue
    }
    const c = column(m.of, `measure ${name}`)
    if (!c) {
      continue
    }
    const kind = kinds[c.type]
    if ((m.fn === 'sum' || m.fn === 'avg') && kind !== 'number') {
      reasons.push(`measure ${name}: ${m.fn} of ${m.of}, a ${c.type}, which is no number`)
    } else if ((m.fn === 'min' || m.fn === 'max') && (kind === 'shown' || kind === 'boolean')) {
      reasons.push(`measure ${name}: ${m.fn} of ${m.of}, a ${c.type}, which has no order`)
    } else if (c.money && c.money !== 'base' && m.fn !== 'count') {
      // An amount whose row names its currency is summed, averaged or
      // compared only within one: the report groups by that currency, or
      // keeps one by a filter, so no figure adds or orders unlike
      // currencies, until foreign exchange is built. One held to the base
      // is in one already.
      const by = `${m.of.slice(0, m.of.indexOf('.'))}.${c.money}`
      if (!fields.includes(by) && !(report.where ?? []).some((f) => f.field === by && f.op === '=')) {
        reasons.push(
          `measure ${name}: ${m.fn} of ${m.of} would add amounts in unlike currencies, and foreign exchange is not yet supported: show ${by} as a field, so each currency has its own figure, or keep one currency with ${by} =`,
        )
      }
    }
  }

  // Which rows it reads: a shared view by no field below its grain.
  for (const f of report.where ?? []) {
    filter(f, column(f.field, 'filter'), reasons)
    const at = f.field.indexOf('.')
    const audience = at > 0 && Object.hasOwn(report.from, f.field.slice(0, at)) ? catalog[report.from[f.field.slice(0, at)]]?.audience : undefined
    if (audience?.kind === 'shared' && !audience.by.includes(f.field.slice(at + 1))) {
      reasons.push(`filter ${f.field}: ${report.from[f.field.slice(0, at)]} is shared by ${audience.by.join(', ') || 'nothing'}, and no report filters it finer`)
    }
  }

  // Whom it reads for: a run of a scoped view, its reader and the circles
  // they read it in; a saved definition, no one.
  const reader = report.reader
  if (saved && reader !== undefined) {
    reasons.push('a saved report names no reader: whoever runs it reads it')
  }
  if (!saved && reader !== undefined && !(reader && (reader.person === null || typeof reader.person === 'string') && reader.circles && typeof reader.circles === 'object')) {
    reasons.push('a reader is a person, or null, and the circles they read each scoped view in')
  }
  const strings = (cs: unknown) => Array.isArray(cs) && cs.every((c) => typeof c === 'string')
  for (const [as, view] of saved ? [] : views) {
    const audience = catalog[view]?.audience
    if (audience?.kind !== 'scoped') {
      continue
    }
    if (!reader) {
      reasons.push(`${as} (${view}) is scoped: a report reading it names its reader`)
    } else if (audience.read) {
      // Read by each row's feat: the circles they read each feat's records in.
      if (!reader.reads || typeof reader.reads !== 'object' || !Object.values(reader.reads).every(strings)) {
        reasons.push(`${as} (${view}) is read by each row's ${audience.read}: the circles the reader reads each feat's records in are not given`)
      }
    } else if (!strings(reader.circles?.[view])) {
      reasons.push(`${as} (${view}) is scoped: the reader's circles in it are not given`)
    }
  }
  // A counted view's run, its reader with the circles their powers over
  // its contributions' feat cover, and open books' disclosure rule; and
  // its contributions, with the floor they declare and every view they
  // draw on in the catalog.
  for (const [as, view] of saved ? [] : views) {
    const by = counter(catalog, view)
    if (!by) {
      continue
    }
    if (!by.floor) {
      reasons.push(`${as} (${view}) is counted, and its contributions, ${by.view}, declare no floor: '; floor <n> contributors, largest <p>%, two <q>%'`)
    }
    for (const d of by.drawing.filter((d) => catalog[d]?.audience.kind !== 'contributions')) {
      reasons.push(`${as} (${view}) is counted, and its contributions draw on ${d}, which is no contributions view the slices publish`)
    }
    const opens = reader?.opens?.[by.feat] ?? []
    if (!reader) {
      reasons.push(`${as} (${view}) is counted: a report reading it names its reader`)
    } else if (!reader.opens || typeof reader.opens !== 'object' || !Array.isArray(opens) || !opens.every((c) => typeof c === 'string')) {
      reasons.push(`${as} (${view}) is counted: the circles the reader's powers over ${by.feat} cover are not given`)
    } else if (reader.disclosure === undefined || (reader.disclosure !== null && !rule(reader.disclosure))) {
      reasons.push(`${as} (${view}) is counted: open books' disclosure values are not given, null where no rule stands`)
    } else if (reader.floored !== undefined && !(Array.isArray(reader.floored) && reader.floored.every((p) => typeof p === 'string'))) {
      reasons.push(`${as} (${view}) is counted: those who keep each floor on their own figures are a list of people`)
    }
  }

  // How it orders them: by what it shows.
  const shown = new Set([...fields, ...measures.map(([n]) => n)])
  for (const o of report.order ?? []) {
    const by = o.startsWith('-') ? o.slice(1) : o
    if (!shown.has(by)) {
      reasons.push(`order ${o}: a report orders by a field it shows or a measure`)
    }
  }
  const limit = report.limit
  if (limit !== undefined && !(Number.isInteger(limit) && limit >= 1 && limit <= MAX_ROWS)) {
    reasons.push(`limit ${limit}: a whole number from 1 to ${MAX_ROWS}`)
  }

  // Whom it reads about: every personal field declared, and only those.
  for (const field of touched) {
    const [as, name] = [field.slice(0, field.indexOf('.')), field.slice(field.indexOf('.') + 1)]
    if (catalog[report.from[as]]?.columns[name]?.personal && !personal.has(field)) {
      reasons.push(`${field} is personal: a report reading it declares it in personal`)
    }
  }
  for (const field of personal) {
    const [as, name] = [field.slice(0, field.indexOf('.')), field.slice(field.indexOf('.') + 1)]
    if (!catalog[report.from[as]]?.columns[name]?.personal) {
      reasons.push(`personal ${field}: no personal column the report reads`)
    }
  }
  return [...new Set(reasons)]
}

// The contributions view that counts a shared view, the feat whose
// powers read its rows, the floor it declares and the contributions it
// draws on; none for a view no contributions count.
export function counter(catalog: Catalog, view: string): { view: string; feat: string; floor: Disclosure | null; drawing: string[] } | null {
  for (const [name, v] of Object.entries(catalog)) {
    if (v.audience.kind === 'contributions' && v.audience.of === view && catalog[view]?.audience.kind === 'shared') {
      return { view: name, feat: v.audience.feat, floor: v.audience.floor, drawing: v.audience.drawing }
    }
  }
  return null
}

// Whether disclosure values are sound: a whole number of people, and two
// shares in percent, the second no less than the first.
function disclosure(d: Disclosure): boolean {
  const share = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 100
  return !!d && typeof d === 'object' && Number.isInteger(d.contributors) && d.contributors >= 1 && share(d.largest) && share(d.two) && d.largest <= d.two
}

// Whether a disclosure rule is sound: its values for every view, or
// null, and each view's.
function rule(r: Rule): boolean {
  return (
    typeof r === 'object' &&
    (r.every === null || disclosure(r.every)) &&
    !!r.views &&
    typeof r.views === 'object' &&
    Object.values(r.views).every(disclosure)
  )
}

// The strictest of disclosure values: the most contributors any asks,
// and the smallest shares.
export function strictest(ds: Disclosure[]): Disclosure {
  return {
    contributors: Math.max(...ds.map((d) => d.contributors)),
    largest: Math.min(...ds.map((d) => d.largest)),
    two: Math.min(...ds.map((d) => d.two)),
  }
}

// The values a counted view's cells are released at, by its
// contributions and those they draw on, each read as the rule names it
// for the view it counts, else as the rule's values for every view, else
// as its floor: `values` the strictest of them, null where no rule
// stands; and `special`, the measures any of them marks special, held at
// the strictest of those values and every floor.
export function released(catalog: Catalog, view: string, r: Rule | null): { values: Disclosure | null; floor: Disclosure; special: Set<string> } | null {
  const by = counter(catalog, view)
  if (!by?.floor) {
    return null
  }
  const inputs = [by.view, ...by.drawing].map((name) => ({ name, audience: catalog[name].audience as Extract<Audience, { kind: 'contributions' }> }))
  const floors = inputs.map((i) => i.audience.floor as Disclosure)
  const values = r ? strictest(inputs.map((i) => r.views[i.audience.of] ?? r.every ?? (i.audience.floor as Disclosure))) : null
  const special = new Set(inputs.flatMap((i) => Object.entries(catalog[i.name].columns).filter(([, c]) => c.special).map(([c]) => c)))
  return { values, floor: strictest(floors), special }
}

function filter(f: Filter, c: Column | null, reasons: string[]) {
  const ops = ['=', '<>', '<', '<=', '>', '>=', 'in', 'null', 'not null']
  if (!ops.includes(f.op)) {
    reasons.push(`filter ${f.field}: ${f.op} is no comparison (${ops.join(', ')})`)
    return
  }
  if (f.op === 'null' || f.op === 'not null') {
    if (f.value !== undefined) {
      reasons.push(`filter ${f.field} ${f.op} takes no value`)
    }
    return
  }
  if (!c) {
    return
  }
  const kind = kinds[c.type]
  if (kind === 'shown') {
    reasons.push(`filter ${f.field}: a ${c.type} is only shown, never compared`)
    return
  }
  if (kind === 'boolean' && !['=', '<>', 'in'].includes(f.op)) {
    reasons.push(`filter ${f.field}: a boolean is equal or not, never ${f.op}`)
  }
  const values = f.op === 'in' ? f.value : [f.value]
  if (!Array.isArray(values) || !values.length || values.length > MAX_IN) {
    reasons.push(`filter ${f.field} ${f.op}: ${f.op === 'in' ? `a list of 1 to ${MAX_IN} values` : 'one value'}`)
    return
  }
  for (const v of values) {
    if (!fits(v, kind, c.type)) {
      reasons.push(`filter ${f.field} ${f.op} ${JSON.stringify(v)}: not a ${c.type}`)
    }
  }
}

function fits(v: Value | Value[] | undefined, kind: Kind, type: Type): boolean {
  switch (kind) {
    case 'number':
      return typeof v === 'number' && Number.isFinite(v) && (type === 'numeric' || Number.isInteger(v))
    case 'text':
      return typeof v === 'string' && !v.includes('\0')
    case 'boolean':
      return typeof v === 'boolean'
    case 'date':
      return typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(v))
    default:
      return false
  }
}

// A checked report as one statement over the shell's attach of the scope,
// `db`, and the rows it returns, as it fetches one past them to know there
// are more, each scoped view kept to its reader's rows, in the join that
// meets it. Every name in it is the catalog's, quoted, and every value a
// literal of its column's type, checked first: the shell's protocol carries
// no bound parameters.
export function compile(report: Report, catalog: Catalog, db = 'scope'): { sql: string; limit: number; withheld: string | null } {
  const reasons = check(report, catalog)
  if (reasons.length) {
    throw new Invalid(reasons)
  }
  const typeOf = (field: string) => {
    const at = field.indexOf('.')
    return catalog[report.from[field.slice(0, at)]].columns[field.slice(at + 1)].type
  }
  const ref = (field: string) => {
    const at = field.indexOf('.')
    return `${quote(field.slice(0, at))}.${quote(field.slice(at + 1))}`
  }
  const table = (view: string) => `${quote(db)}.${view.split('.').map(quote).join('.')}`
  // The rows of a scoped view its reader reads: those of the circles they
  // read it in, and those that are theirs; none where neither is given.
  // One read by each row's feat keeps a row only where its circle is one
  // they read that feat's records in.
  const kept = (as: string, view: string): string | null => {
    const audience = catalog[view].audience
    if (audience.kind !== 'scoped') {
      return null
    }
    const reader = report.reader as Reader
    if (audience.read) {
      const each = Object.entries(reader.reads ?? {})
        .filter(([, circles]) => circles.length)
        .map(([feat, circles]) => `(${quote(as)}.${quote(audience.read as string)} = ${text(feat)} AND ${quote(as)}.${quote(audience.circle)} IN (${circles.map(text).join(', ')}))`)
      return each.length ? `(${each.join(' OR ')})` : 'FALSE'
    }
    const circles = reader.circles[view]
    const either = [
      circles.length ? `${quote(as)}.${quote(audience.circle)} IN (${circles.map(text).join(', ')})` : '',
      audience.whose && reader.person !== null ? `${quote(as)}.${quote(audience.whose)} = ${text(reader.person)}` : '',
    ].filter(Boolean)
    return either.length ? `(${either.join(' OR ')})` : 'FALSE'
  }
  const views = Object.entries(report.from)
  const reader = report.reader as Reader
  // A counted view's contributions, the keys of its cells, the measures
  // it sums, each a column of the contributions by the name of the view's
  // own, and the values `released` gives it for the reader's rule.
  const counted = (view: string) => {
    const by = counter(catalog, view)
    if (!by) {
      return null
    }
    const cut = (catalog[view].audience as { by: string[] }).by
    const sums = Object.keys(catalog[by.view].columns).filter((c) => c in catalog[view].columns && !cut.includes(c))
    return { by, cut, sums, at: released(catalog, view, reader.disclosure ?? null) }
  }
  // Each person's part of each measure of each cell, counted by its size,
  // whether it is the reader's own: theirs, or in a circle their powers
  // over its feat cover; and whether its person keeps each floor on their
  // own figures, outside the electorate of the motion that adopted the
  // rule and not opted in.
  const parts = (view: string): string => {
    const { by, cut, sums } = counted(view)!
    const keys = cut.map(quote).join(', ')
    const opens = reader.opens?.[by.feat] ?? []
    const own = [
      reader.person !== null ? `"person" = ${text(reader.person)}` : '',
      opens.length ? `"circle" IN (${opens.map(text).join(', ')})` : '',
    ].filter(Boolean)
    const floored = reader.floored ?? []
    return [
      `SELECT ${keys}, "person", bool_and(coalesce(${own.length ? own.join(' OR ') : 'FALSE'}, FALSE)) AS own`,
      `, ${floored.length ? `coalesce("person" IN (${floored.map(text).join(', ')}), FALSE)` : 'FALSE'} AS floored`,
      ...sums.map((m, i) => `, sum(abs(${quote(m)})) AS a${i}`),
      `FROM ${table(by.view)} GROUP BY ${keys}, "person"`,
    ].join(' ')
  }
  const passes = (c: string, i: number, v: Disclosure) =>
    `${c}.l${i} * 100 <= ${v.largest} * ${c}.t${i} AND (${c}.l${i} + ${c}.s${i}) * 100 <= ${v.two} * ${c}.t${i}`
  // The cells of a counted view, each with its contributors, whether it
  // is the reader's own, and, on each measure, its whole, its largest
  // part and its second; and whether the reader may read it, `shown`:
  // their own, or shared by open books at the values `released` gives, a
  // cell too few people put into, or one or two make most of on any one
  // measure, withheld, and a special measure tested at its floor too, in
  // a cell anyone put into it, as every measure is in a cell holding a
  // part of someone floored. A measure no one put into discloses no
  // share, but a cell no one put into on any is withheld. Where no rule
  // stands, it shares none.
  // A contributions view's amounts are in one currency for each of its
  // keys: a month's payslips, a distribution's parts and credits, the
  // capital and the base-only project totals each are, so a cell sums
  // like with like.
  const cells = (view: string): string => {
    const { cut, sums, at } = counted(view)!
    const keys = cut.map(quote).join(', ')
    const d = at?.values
    const shared =
      at && d && sums.length
        ? `(_c.n >= ${d.contributors} AND (${sums.map((_, i) => `_c.t${i} > 0`).join(' OR ')}) AND ${sums
            .map((m, i) => {
              const s = strictest([d, at.floor])
              const floored = `(_c.t${i} = 0 OR (_c.n >= ${s.contributors} AND ${passes('_c', i, s)}))`
              return at.special.has(m) ? floored : `(CASE WHEN _c.floored THEN ${floored} ELSE (_c.t${i} = 0 OR (${passes('_c', i, d)})) END)`
            })
            .join(' AND ')})`
        : 'FALSE'
    return [
      `SELECT _c.*, (_c.own OR ${shared}) AS shown FROM (`,
      `SELECT ${keys}, count(*) AS n, bool_and(_p.own) AS own, bool_or(_p.floored) AS floored`,
      ...sums.map((_, i) => `, sum(_p.a${i}) AS t${i}, max(_p.a${i}) AS l${i}, coalesce(sum(_p.a${i}) FILTER (WHERE _p.r${i} = 2), 0) AS s${i}`),
      `FROM (SELECT _q.*`,
      ...sums.map((_, i) => `, row_number() OVER (PARTITION BY ${keys} ORDER BY _q.a${i} DESC, _q."person") AS r${i}`),
      `FROM (${parts(view)}) AS _q) AS _p GROUP BY ${keys}) AS _c`,
    ].join(' ')
  }
  // The counted views related to one: those whose contributions are its
  // own or draw on the same, each sound and summing a measure of a name
  // it sums. A run checks every one, whether the report reads it or not.
  const lineage = (view: string) => {
    const by = counter(catalog, view)
    return by ? [by.view, ...by.drawing] : []
  }
  const related = (view: string): string[] =>
    Object.keys(catalog)
      .filter((w) => w !== view && counter(catalog, w)?.floor && lineage(w).every((n) => catalog[n]?.audience.kind === 'contributions'))
      .filter((w) => lineage(w).some((n) => lineage(view).includes(n)) && counted(w)!.sums.some((m) => counted(view)!.sums.includes(m)))
      .sort()
  // The cells withheld by their difference, of `small`'s or of `large`'s:
  // a cell of `small` shown whose contributors are all among those of a
  // cell of `large` shown, agreeing on every key the two views share,
  // fewer of them or, as many, its view's name first, where each person's
  // part of the larger less their part of the smaller, on any measure
  // both sum, fails as a cell at the stricter values of the two, a special
  // measure's at their floors too, and every measure's where either cell
  // holds a part of someone floored. The smaller is withheld, whether or not
  // the larger is the reader's own, which they read exact; but where the
  // smaller is their own, which they read whole whatever is withheld, the
  // larger is, and two cells of their own need no check.
  const differenced = (small: string, large: string, pick: 'small' | 'large'): string => {
    const [s, l] = [counted(small)!, counted(large)!]
    const both = s.sums.filter((m) => l.sums.includes(m))
    const meets = (a: string, b: string, keys: string[]) => keys.map((k) => `${a}.${quote(k)} IS NOT DISTINCT FROM ${b}.${quote(k)}`)
    const on = meets('_s', '_l', s.cut.filter((k) => l.cut.includes(k)))
    const v = strictest([s.at?.values, l.at?.values].filter((d): d is Disclosure => !!d))
    const floors = strictest([v, s.at!.floor, l.at!.floor])
    const test = (k: number, at: Disclosure) => `(_x.t${k} = 0 OR (_x.n${k} >= ${at.contributors} AND ${passes('_x', k, at)}))`
    const tests = both.map((m, k) =>
      s.at?.special.has(m) || l.at?.special.has(m) ? test(k, floors) : `(CASE WHEN _s.floored OR _l.floored THEN ${test(k, floors)} ELSE ${test(k, v)} END)`,
    )
    const larger = `SELECT * FROM (${parts(large)}) AS _q WHERE ${meets('_q', '_l', l.cut).join(' AND ')}`
    const smaller = `SELECT * FROM (${parts(small)}) AS _q WHERE ${meets('_q', '_s', s.cut).join(' AND ')}`
    const difference = [
      `SELECT ${both
        .map((_, k) => `count(*) FILTER (WHERE _d.d${k} > 0) AS n${k}, coalesce(sum(_d.d${k}), 0) AS t${k}, coalesce(max(_d.d${k}), 0) AS l${k}, coalesce(sum(_d.d${k}) FILTER (WHERE _d.r${k} = 2), 0) AS s${k}`)
        .join(', ')}`,
      `FROM (SELECT _e.*`,
      ...both.map((_, k) => `, row_number() OVER (ORDER BY _e.d${k} DESC, _e."person") AS r${k}`),
      `FROM (SELECT _pl."person"`,
      ...both.map((m, k) => `, abs(_pl.a${l.sums.indexOf(m)} - coalesce(_ps.a${s.sums.indexOf(m)}, 0)) AS d${k}`),
      `FROM (${larger}) AS _pl LEFT JOIN (${smaller}) AS _ps ON _ps."person" IS NOT DISTINCT FROM _pl."person") AS _e) AS _d`,
    ].join(' ')
    const nests = `NOT EXISTS (SELECT 1 FROM (${smaller}) AS _ps WHERE NOT EXISTS (SELECT 1 FROM (${larger}) AS _pl WHERE _pl."person" IS NOT DISTINCT FROM _ps."person"))`
    const side = pick === 'small' ? '_s' : '_l'
    return [
      `SELECT ${(pick === 'small' ? s : l).cut.map((k) => `${side}.${quote(k)}`).join(', ')}`,
      `FROM (${cells(small)}) AS _s JOIN (${cells(large)}) AS _l ON ${on.length ? on.join(' AND ') : 'TRUE'}`,
      `JOIN LATERAL (${difference}) AS _x ON TRUE`,
      `WHERE _s.shown AND _l.shown AND ${pick === 'small' ? 'NOT _s.own' : '_s.own AND NOT _l.own'}`,
      `AND (_s.n < _l.n OR (_s.n = _l.n AND ${small < large ? 'TRUE' : 'FALSE'}))`,
      `AND ${nests} AND NOT (${tests.join(' AND ')})`,
    ].join(' ')
  }
  // The cells of a counted view its reader may not read: those the cell
  // test withholds, and those withheld by their difference from a cell of
  // a related view, all at once over the cells the cell test shows, so no
  // order among them changes which. A view open books shares none of, as
  // where no rule stands, shows only the reader's own cells, none of them
  // withheld by its difference.
  const withheld = (view: string): string | null => {
    const at = counted(view)
    if (!at) {
      return null
    }
    return [
      `SELECT ${at.cut.map((k) => `_c.${quote(k)}`).join(', ')} FROM (${cells(view)}) AS _c WHERE NOT _c.shown`,
      ...(at.at?.values ? related(view).flatMap((w) => [`UNION ${differenced(view, w, 'small')}`, `UNION ${differenced(w, view, 'large')}`]) : []),
    ].join(' ')
  }
  // A view as the report reads it: a counted one without the cells its
  // reader may not read, left out before the report joins, filters or
  // sums, so no total it shows is had less a withheld cell.
  const source = (view: string): string => {
    const cells = withheld(view)
    if (!cells) {
      return table(view)
    }
    const keys = (catalog[view].audience as { by: string[] }).by
    const meets = keys.map((k) => `_w.${quote(k)} IS NOT DISTINCT FROM _v.${quote(k)}`).join(' AND ')
    return `(SELECT _v.* FROM ${table(view)} AS _v WHERE NOT EXISTS (SELECT 1 FROM (${cells}) AS _w WHERE ${meets}))`
  }
  const joins = report.join ?? []
  const from = views
    .map(([as, view], i) => {
      if (i === 0) {
        return `${source(view)} AS ${quote(as)}`
      }
      const before = new Set(views.slice(0, i).map(([a]) => a))
      const on = joins
        .filter(([a, b]) => (a.startsWith(`${as}.`) && before.has(b.split('.')[0])) || (b.startsWith(`${as}.`) && before.has(a.split('.')[0])))
        .map(([a, b]) => `${ref(a)} = ${ref(b)}`)
        .concat(kept(as, view) ?? [])
      return `${report.outer?.includes(as) ? 'LEFT JOIN' : 'JOIN'} ${source(view)} AS ${quote(as)} ON ${on.join(' AND ')}`
    })
    .join(' ')
  const fields = report.fields ?? []
  const measures = Object.entries(report.measures ?? {})
  const select = [
    ...fields.map((f) => `${ref(f)} AS ${quote(f)}`),
    ...measures.map(([name, m]) => `${m.fn}(${m.of ? ref(m.of) : '*'}) AS ${quote(name)}`),
  ]
  const filters = (report.where ?? []).map((f) => {
    if (f.op === 'null') {
      return `${ref(f.field)} IS NULL`
    }
    if (f.op === 'not null') {
      return `${ref(f.field)} IS NOT NULL`
    }
    if (f.op === 'in') {
      return `${ref(f.field)} IN (${(f.value as Value[]).map((v) => literal(v, typeOf(f.field))).join(', ')})`
    }
    return `${ref(f.field)} ${f.op} ${literal(f.value as Value, typeOf(f.field))}`
  })
  const first = kept(...views[0])
  const where = first ? [first, ...filters] : filters
  const limit = report.limit ?? MAX_ROWS
  const order = (report.order ?? []).map((o) => (o.startsWith('-') ? `${quote(o.slice(1))} DESC` : quote(o)))
  const sql = [
    `SELECT ${select.join(', ')}`,
    `FROM ${from}`,
    where.length ? `WHERE ${where.join(' AND ')}` : '',
    measures.length && fields.length ? `GROUP BY ${fields.map(ref).join(', ')}` : '',
    order.length ? `ORDER BY ${order.join(', ')}` : '',
    `LIMIT ${limit + 1}`,
  ]
    .filter(Boolean)
    .join(' ')
  const left = views.map(([, view]) => withheld(view)).filter((c): c is string => c !== null)
  return {
    sql,
    limit,
    withheld: left.length ? `SELECT ${left.map((c) => `(SELECT count(*) FROM (${c}) AS _w)`).join(' + ')} AS n` : null,
  }
}

// A checked value as a literal of its column's type.
function literal(v: Value, type: Type): string {
  switch (kinds[type]) {
    case 'number':
      return String(v)
    case 'boolean':
      return v ? 'TRUE' : 'FALSE'
    case 'date':
      return `${type === 'date' ? 'DATE' : 'TIMESTAMPTZ'} ${text(String(v))}`
    default:
      return text(String(v))
  }
}

const text = (s: string) => `'${s.replaceAll("'", "''")}'`
