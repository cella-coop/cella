import { base, country, minor, thousandths, type Form, type FormFields } from '@cella/org-db'

// A country's VAT rates, in percent as a form types them: its standard
// rate, then its reduced ones, highest first.
export interface Rates {
  standard: string
  reduced: readonly string[]
}

// Each country's VAT rates, by its ISO 3166-1 code.
export const rates: Readonly<Record<string, Rates>> = {
  // Code général des impôts, art. 278 to 281 nonies.
  FR: { standard: '20', reduced: ['10', '5.5', '2.1'] },
  // Ley 37/1992 del IVA, art. 90 and 91: the state's, in the peninsula
  // and the Balearic Islands.
  ES: { standard: '21', reduced: ['10', '4'] },
  // The United States levies no VAT: a line carries none, and what a sale
  // owes the state is its sales tax, by its state and locality.
  US: { standard: '0', reduced: [] },
  // Value Added Tax Act 1994, s. 2, 29A and 30: the UK's, the zero rate
  // the lowest of its reduced ones.
  GB: { standard: '20', reduced: ['5', '0'] },
}

// A country's standard rate, the build's country's where none is named;
// a country the library holds no rates for is refused by its code.
export function standard(of: string = country): string {
  const held = Object.hasOwn(rates, of) ? rates[of] : undefined
  if (!held) {
    throw new Error(`the VAT library holds no rates for ${of}`)
  }
  return held.standard
}

// A line as a write's request holds it: its rate in thousandths of a
// percent, so that a signed request holds an integer (20000 for France's
// standard rate, 5500 for 5,5 %, 9375 for a Californian 9,375 %), or, as
// each command's contract held it before, in hundredths (2000, 550),
// which a line still sending only them is read by until every caller has
// moved (architecture/axioms.md, "V. Evolution"); where it sends both, the
// thousandths are its rate.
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

// The net of a document's lines at one VAT rate and the tax on it, in
// cents.
export interface Taxed {
  rate: string
  base: number
  tax: number
}

// The fields `lines` reads, each a list of texts, one per line: a slice
// whose form reads its lines by it declares them by this declaration,
// beside its own (architecture/shells.md, "Rest").
export const lined = {
  description: { kind: 'texts' },
  quantity: { kind: 'texts' },
  unit_price: { kind: 'texts' },
  vat_rate: { kind: 'texts' },
} as const satisfies FormFields

// The lines a form types, each field repeated once per line, in order:
// amounts in euros, VAT rates in percent to the thousandth, sent in
// thousandths, so a typed 8,875 % holds, `rate` where one is left empty,
// the build's country's standard rate unless it names another. A line
// without a description is dropped; no line at all is refused.
export function lines(form: Form, rate?: string): Line[] {
  const quantities = form.all('quantity')
  const prices = form.all('unit_price')
  const given = form.all('vat_rate')
  const typed = form
    .all('description')
    .map((description, i) => ({
      description,
      quantity: quantities[i] || '1',
      unit_price: minor(prices[i] ?? '', base, false),
      vat_thousandths: thousandths(given[i] || (rate ?? standard())),
    }))
    .filter((l) => l.description.trim())
  if (!typed.length) {
    throw new Error('at least one line is needed')
  }
  return typed
}

// The lines a request holds, passed as JSON in the parameter named
// (`$5`), read into rows numbered from 1: each with its description,
// quantity, unit price and rate in percent, its thousandths divided by
// 1000, or its hundredths by 100 where it sends only them, and its
// `amount` and `vat` in cents, by `cella.line_amount` and
// `cella.line_vat`. A handler inserts its lines and sums its document
// from it, in its own write.
export const priced = (param: string) => `
  SELECT p.n, p.description, p.quantity, p.unit_price, p.vat_rate, p.amount, cella.line_vat(p.amount, p.vat_rate) AS vat
  FROM (
    SELECT x.n::integer AS n, x.description, x.quantity, x.unit_price, round(coalesce(x.vat_thousandths, x.vat_rate * 10) / 1000.0, 3) AS vat_rate,
           cella.line_amount(x.quantity, x.unit_price) AS amount
    FROM ROWS FROM (jsonb_to_recordset(${param}::jsonb)
           AS (description text, quantity numeric, unit_price bigint, vat_thousandths bigint, vat_rate bigint))
      WITH ORDINALITY AS x (description, quantity, unit_price, vat_thousandths, vat_rate, n)
  ) p`
