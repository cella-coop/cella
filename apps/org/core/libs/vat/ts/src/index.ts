import { base, country, minor, subdivision, thousandths, type Form, type FormFields } from '@cella/org-db'

// One tax a jurisdiction levies on a sale, a levy: its key, which names
// its accounts in the journal's data and its place in the return, its
// name as a document prints it, and its rates in percent as a form types
// them, its standard rate, then its reduced ones, highest first. Every
// jurisdiction's first levy is its value-added tax, keyed `vat`, the one a
// line's own rate carries; each levy it stacks on it is taxed on the same
// net beside it, on a line, an account and a place in the return of its
// own.
export interface Levy {
  levy: string
  name: string
  standard: string
  reduced: readonly string[]
}

// Canada's GST, 5 %, every supply's that is not zero-rated, as basic
// groceries and exports are (Excise Tax Act, s. 165 and Schedule VI): the
// first levy of each province but those whose HST takes its place.
const gst: Levy = { levy: 'vat', name: 'GST', standard: '5', reduced: ['0'] }

// Where a province harmonised its sales tax with the GST, the HST is the
// sum of both, one levy on the GST's return and in its accounts (s. 165(2)
// and Schedule VIII).
const hst = (standard: string): Levy => ({ levy: 'vat', name: 'HST', standard, reduced: ['0'] })

// The levies of each country, by its ISO 3166-1 code, and of a province,
// by its ISO 3166-2 code, where it levies its own beside the country's or
// in its place, the VAT first.
export const levies: Readonly<Record<string, readonly Levy[]>> = {
  // Code général des impôts, art. 278 to 281 nonies.
  FR: [{ levy: 'vat', name: 'VAT', standard: '20', reduced: ['10', '5.5', '2.1'] }],
  // Ley 37/1992 del IVA, art. 90 and 91: the state's, in the peninsula
  // and the Balearic Islands.
  ES: [{ levy: 'vat', name: 'VAT', standard: '21', reduced: ['10', '4'] }],
  // The United States levies no VAT: a line carries none, and what a sale
  // owes the state is its sales tax, by its state and locality, which a
  // line carries as its rate.
  US: [{ levy: 'vat', name: 'VAT', standard: '0', reduced: [] }],
  // Value Added Tax Act 1994, s. 2, 29A and 30: the UK's, the zero rate
  // the lowest of its reduced ones.
  GB: [{ levy: 'vat', name: 'VAT', standard: '20', reduced: ['5', '0'] }],
  CA: [gst],
  // 13 % in Ontario, 14 % in Nova Scotia, 15 % in New Brunswick,
  // Newfoundland and Labrador and Prince Edward Island.
  'CA-ON': [hst('13')],
  'CA-NS': [hst('14')],
  'CA-NB': [hst('15')],
  'CA-NL': [hst('15')],
  'CA-PE': [hst('15')],
  // Quebec's QST, 9.975 %, on the price without the GST (Act respecting
  // the Québec sales tax, s. 16), returned to Revenu Québec apart.
  'CA-QC': [gst, { levy: 'qst', name: 'QST', standard: '9.975', reduced: ['0'] }],
  // The retail sales taxes beside the GST: British Columbia's PST, 7 %
  // (Provincial Sales Tax Act, s. 37), Saskatchewan's, 6 % (The Provincial
  // Sales Tax Act, s. 5), and Manitoba's RST, 7 % (The Retail Sales Tax
  // Act, s. 2). No input tax credit recovers them: what a purchase paid of
  // one is its cost.
  'CA-BC': [gst, { levy: 'pst', name: 'PST', standard: '7', reduced: ['0'] }],
  'CA-SK': [gst, { levy: 'pst', name: 'PST', standard: '6', reduced: ['0'] }],
  'CA-MB': [gst, { levy: 'pst', name: 'RST', standard: '7', reduced: ['0'] }],
}

// A country's or a province's levies, the build's province's where none
// is named and the library holds its own, else the build's country's; a
// province it holds none for takes its country's, and a country it holds
// none for is refused by its code.
export function stack(of: string = subdivision ?? country): readonly Levy[] {
  const at = Object.hasOwn(levies, of) || !of.includes('-') ? of : of.slice(0, of.indexOf('-'))
  const held = Object.hasOwn(levies, at) ? levies[at] : undefined
  if (!held) {
    throw new Error(`the VAT library holds no rates for ${of}`)
  }
  return held
}

// A country's or a province's standard VAT rate, its first levy's, as
// `stack` finds it.
export function standard(of?: string): string {
  return stack(of)[0].standard
}

// The name a document prints for a levy of the build's jurisdiction, or
// of the one named; a levy it does not stack is named by its key.
export function named(levy: string, of?: string): string {
  return stack(of).find((l) => l.levy === levy)?.name ?? levy
}

// A line as a write's request holds it: its rate in thousandths of a
// percent, so that a signed request holds an integer (20000 for France's
// standard rate, 5500 for 5,5 %, 9375 for a Californian 9,375 %), or, as
// each command's contract held it before, in hundredths (2000, 550),
// which a line still sending only them is read by until every caller has
// moved (architecture/axioms.md, "V. Evolution"); where it sends both, the
// thousandths are its rate. Its rate is its VAT's, its jurisdiction's
// first levy; a levy stacked on it is a `Stacked` of the request's own.
export type Line = Priced & (
  | { vat_thousandths: number; vat_rate?: number }
  | { vat_thousandths?: number; vat_rate: number }
)

interface Priced {
  description: string
  // A decimal, as text, so that 2.5 days stays exact.
  quantity: string
  // Cents.
  unit_price: number
}

// A levy stacked on a line's VAT, as a write's request holds it beside
// its lines: the line, by its number from 1, the levy by its key (`qst`),
// and its rate in thousandths of a percent (9975 for Quebec's 9,975 %). A
// line bears only the levies named for it.
export interface Stacked {
  line: number
  levy: string
  thousandths: number
}

// The net of a document's lines at one rate of one levy and the tax on
// it, in cents.
export interface Taxed {
  levy: string
  rate: string
  base: number
  tax: number
}

// The fields `lines` reads, each a list of texts, one per line: a slice
// whose form reads its lines by it declares them by this declaration,
// beside its own (architecture/shells.md, "Rest"); and one rate for each levy the
// build's jurisdiction stacks, `<levy>_rate` (`qst_rate`).
export const lined: FormFields = {
  description: { kind: 'texts' },
  quantity: { kind: 'texts' },
  unit_price: { kind: 'texts' },
  vat_rate: { kind: 'texts' },
  ...Object.fromEntries(stack().slice(1).map((l) => [`${l.levy}_rate`, { kind: 'texts' }])),
}

// The lines a form types and the levies stacked on them, each field
// repeated once per line, in order: amounts in the base currency, rates
// in percent to the thousandth, sent in thousandths, so a typed 8,875 %
// holds. A VAT rate left empty is `rate`, the build's standard one unless
// it names another; a stacked levy's left empty is its standard rate on a
// line that bears VAT and none on a line that bears none, as a zero-rated
// or exempt supply bears none of the levies stacked on its VAT; the
// levies are the build's jurisdiction's, or those of the one named. A line
// without a description is dropped; no line at all is refused.
export function taxed(form: Form, rate?: string, of?: string): { lines: Line[]; stacked: Stacked[] } {
  const quantities = form.all('quantity')
  const prices = form.all('unit_price')
  const given = form.all('vat_rate')
  const levied = stack(of)
    .slice(1)
    .map((l) => ({ levy: l, typed: form.all(`${l.levy}_rate`) }))
  const kept = form
    .all('description')
    .map((description, i) => ({
      i,
      line: {
        description,
        quantity: quantities[i] || '1',
        unit_price: minor(prices[i] ?? '', base, false),
        vat_thousandths: thousandths(given[i] || (rate ?? standard(of))),
      },
    }))
    .filter((l) => l.line.description.trim())
  if (!kept.length) {
    throw new Error('at least one line is needed')
  }
  const stacked = kept.flatMap(({ i, line }, n) =>
    levied.flatMap(({ levy, typed }) => {
      const own = typed[i]?.trim()
      if (!own && line.vat_thousandths === 0) {
        return []
      }
      return [{ line: n + 1, levy: levy.levy, thousandths: thousandths(own || levy.standard) }]
    }),
  )
  return { lines: kept.map((l) => l.line), stacked }
}

// The lines a form types, as `taxed` reads them.
export function lines(form: Form, rate?: string): Line[] {
  return taxed(form, rate).lines
}

// What is wrong with the levies a request stacks on its lines, or null:
// each names a line it holds, by its number from 1, a levy the
// jurisdiction stacks on its VAT, its key's, and a whole number of
// thousandths, none below nothing, and none twice on a line. Each refusal
// says what would fix it.
export function unstacked(stacked: readonly Stacked[], count: number, of?: string): { reason: string; fix: string } | null {
  const own = stack(of).slice(1).map((l) => l.levy)
  const seen = new Set<string>()
  for (const s of stacked) {
    if (!Number.isInteger(s.line) || s.line < 1 || s.line > count) {
      return { reason: `no line ${s.line}, of the ${count} the request holds, to stack ${s.levy} on`, fix: 'Name the line each levy falls on by its number, from 1.' }
    }
    if (!own.includes(s.levy)) {
      return {
        reason: `the jurisdiction stacks no levy ${s.levy} on its VAT`,
        fix: own.length ? `Stack only ${own.join(', ')}, and carry the VAT as the line's own rate.` : 'Carry the tax as the line\'s own rate.',
      }
    }
    if (!Number.isInteger(s.thousandths) || s.thousandths < 0) {
      return { reason: `line ${s.line}'s ${s.levy} rate is ${s.thousandths} thousandths of a percent`, fix: 'Name each rate in whole thousandths of a percent, 9975 for 9,975 %.' }
    }
    const key = `${s.line} ${s.levy}`
    if (seen.has(key)) {
      return { reason: `line ${s.line} stacks ${s.levy} twice`, fix: 'Name each levy once on a line.' }
    }
    seen.add(key)
  }
  return null
}

// The lines a request holds, passed as JSON in the parameter named
// (`$5`), read into rows numbered from 1: each with its description,
// quantity, unit price and VAT rate in percent, its thousandths divided by
// 1000, or its hundredths by 100 where it sends only them, its `amount`
// and its `vat` in cents, by `cella.line_amount` and `cella.line_vat`;
// and, where the levies stacked on its lines are passed in `stacking`,
// each line's own, `stacked`, a list of each levy's key, rate in percent
// and tax in cents, null where it bears none, and their sum, `levied`, 0
// where it bears none. A handler inserts its lines and sums its document
// from it, in its own write: its tax is each line's `vat` and `levied`.
export const priced = (param: string, stacking?: string) => `
  SELECT p.n, p.description, p.quantity, p.unit_price, p.vat_rate, p.amount, cella.line_vat(p.amount, p.vat_rate) AS vat,
         s.stacked, coalesce(s.levied, 0)::bigint AS levied
  FROM (
    SELECT x.n::integer AS n, x.description, x.quantity, x.unit_price, round(coalesce(x.vat_thousandths, x.vat_rate * 10) / 1000.0, 3) AS vat_rate,
           cella.line_amount(x.quantity, x.unit_price) AS amount
    FROM ROWS FROM (jsonb_to_recordset(${param}::jsonb)
           AS (description text, quantity numeric, unit_price bigint, vat_thousandths bigint, vat_rate bigint))
      WITH ORDINALITY AS x (description, quantity, unit_price, vat_thousandths, vat_rate, n)
  ) p
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object('levy', t.levy, 'rate', t.rate::text, 'tax', cella.line_vat(p.amount, t.rate)) ORDER BY t.levy) AS stacked,
           sum(cella.line_vat(p.amount, t.rate)) AS levied
    FROM (
      SELECT y.levy, round(y.thousandths / 1000.0, 3) AS rate
      FROM jsonb_to_recordset(${stacking ? `coalesce(${stacking}::jsonb, '[]')` : `'[]'::jsonb`}) AS y (line integer, levy text, thousandths bigint)
      WHERE y.line = p.n
    ) t
  ) s ON true`

// A levy stacked on a document's VAT by the tax it came to, as a write's
// request holds it where it holds no lines, as an expense's does: the
// levy by its key (`qst`) and its tax in the document's minor units, as
// its receipt prints it, rounded on its own.
export interface Levied {
  levy: string
  cents: number
}

// The fields `levied` reads: one amount in the base currency for each
// levy the build's jurisdiction stacks on its VAT, named by its key
// (`qst`), which a slice whose form reads its levies by it declares
// beside its own (architecture/shells.md, "Rest").
export const levying: FormFields = Object.fromEntries(stack().slice(1).map((l) => [l.levy, { kind: 'money', currency: 'base' }]))

// The levies a form types by their tax, each amount in the base currency
// read into its minor units by string, never through a float; one left
// empty or at nothing is left out, as a purchase that bore none of it.
export function levied(form: Form, of?: string): Levied[] {
  return stack(of)
    .slice(1)
    .flatMap((l) => {
      const typed = form.get(l.levy).trim()
      return typed && !/^[\s0.,]*$/.test(typed) ? [{ levy: l.levy, cents: minor(typed, base, false) }] : []
    })
}

// What is wrong with the levies a request names by their tax, or null:
// each a levy the jurisdiction stacks on its VAT, its key's, a whole
// number of minor units, none below nothing, and none twice. Each
// refusal says what would fix it.
export function unlevied(levied: readonly Levied[], of?: string): { reason: string; fix: string } | null {
  const own = stack(of).slice(1).map((l) => l.levy)
  const seen = new Set<string>()
  for (const l of levied) {
    if (!own.includes(l.levy)) {
      return {
        reason: `the jurisdiction stacks no levy ${l.levy} on its VAT`,
        fix: own.length ? `Name only ${own.join(', ')}, and carry the VAT as its own amount.` : 'Carry the tax as the VAT\'s amount.',
      }
    }
    if (!Number.isInteger(l.cents) || l.cents < 0) {
      return { reason: `the ${l.levy} is ${l.cents} minor units`, fix: 'Name each levy\'s tax in whole minor units, 9975 for 99.75.' }
    }
    if (seen.has(l.levy)) {
      return { reason: `${l.levy} is named twice`, fix: 'Name each levy once.' }
    }
    seen.add(l.levy)
  }
  return null
}
