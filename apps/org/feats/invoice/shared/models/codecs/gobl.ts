// The invoice to and from GOBL, a pure mapping with no I/O: an issued
// invoice as a GOBL `bill/invoice`, and a GOBL invoice read back exactly,
// refused with why where it cannot be. The ledger never stores GOBL's
// shape; a shell or an importer passes through here at the edge.

import { country as built, subdivision, thousandths, type Rounding } from '@cella/org-db'
import { address, amount, lines, minor, percent, plain, rate, schema, tax, times, type Category, type Inbox, type Invoice as Gobl, type Line as GoblLine, type Tax } from '@cella/org-gobl'
import { levies, stack } from '@cella/org-vat'
import type { Printed } from '../invoice.ts'
import type { Address, Party } from '@cella/org-gobl'

// A line as a standard carries it: its quantity and VAT rate in percent as
// plain decimals, `2.5` and `5.5`, its unit price and amount in minor
// units of the invoice's currency, and each levy its jurisdiction stacks
// on its VAT that it bears, by its key and its rate in percent, Quebec's
// QST, none where it bears none.
export interface Carried {
  description: string
  quantity: string
  unit_price: number
  amount: number
  vat_rate: string
  stacked?: { levy: string; rate: string }[]
}

// The seller as a standard carries it: its legal name, VAT number, SIREN
// and seat, and, where a line carries the QST, its QST registration
// number. Its form, capital and trade register are printed on the PDF
// and carried by no field of GOBL's.
export interface Selling {
  name: string | null
  vat: string | null
  siren: string | null
  seat: string | null
  qst?: string
}

// A tax of one levy at one rate: the base its lines carry at that rate,
// and their tax, each line's rounded alone.
export interface ByRate {
  rate: string
  base: number
  tax: number
}

// An invoice as a standard carries it: what a codec writes, and what it
// reads back, the same.
export interface Standard {
  id: string
  series: string
  issued: string
  due: string | null
  currency: string
  bill_to: string
  bill_address: string | null
  label: string
  lines: Carried[]
  // Its VAT by rate: each rate's base, and the VAT of its lines, each
  // rounded alone; none where it carries no VAT.
  taxed: ByRate[]
  // Each levy stacked on its VAT by rate, by its key, as `taxed` holds the
  // VAT; none where no line bears one.
  levied?: (ByRate & { levy: string })[]
  net: number
  // Its tax, its VAT and each levy stacked on it, as the invoice holds it,
  // none where it carries no VAT; its total is its net and its tax.
  vat: number | null
  total: number
  seller: Selling
}

// A registration number as a standard carries it, its spaces dropped.
const spaced = (n: string | null | undefined) => n?.replace(/\s/g, '') ?? null

// An issued invoice, as its PDF prints it, as a standard carries it. A
// void is a fact about it, posted as a credit note, and not carried.
export function standard(p: Printed): Standard {
  const i = p.invoice
  // Each tax by rate in the order of its rates, lowest first.
  const ranked = [...p.taxed].sort((a, b) => thousandths(plain(a.rate)) - thousandths(plain(b.rate)))
  const stacked = ranked.filter((t) => t.levy !== 'vat').sort((a, b) => a.levy.localeCompare(b.levy))
  const qst = i.lines.some((l) => l.stacked.some((s) => s.levy === 'qst')) ? spaced(p.seller.qst) : null
  return {
    id: i.id,
    series: i.series,
    issued: i.issued,
    due: i.due,
    currency: i.currency,
    bill_to: i.bill_to,
    bill_address: i.bill_address,
    label: i.label,
    lines: i.lines.map((l) => ({
      description: l.description,
      quantity: plain(l.quantity),
      unit_price: l.unit_price,
      amount: l.amount,
      vat_rate: plain(l.vat_rate),
      ...(l.stacked.length ? { stacked: l.stacked.map((s) => ({ levy: s.levy, rate: plain(s.rate) })) } : {}),
    })),
    taxed: i.vat === null ? [] : ranked.filter((t) => t.levy === 'vat').map((t) => ({ rate: plain(t.rate), base: t.base, tax: t.tax })),
    ...(stacked.length ? { levied: stacked.map((t) => ({ levy: t.levy, rate: plain(t.rate), base: t.base, tax: t.tax })) } : {}),
    net: i.net,
    vat: i.vat,
    total: i.total,
    seller: { name: p.seller.name, vat: spaced(p.seller.vat), siren: p.seller.siren, seat: p.seller.seat, ...(qst ? { qst } : {}) },
  }
}

// The number within its series: `0044` of `F-2026-0044`.
const code = (s: Standard) => (s.id.startsWith(`${s.series}-`) ? s.id.slice(s.series.length + 1) : s.id)

// The countries whose tax numbers carry no prefix of their own: Canada's
// business number, `123456789RT0001`, and a US EIN. GOBL keeps one as its
// code under the coop's country, and reads it back as that code alone.
const bare = new Set(['CA', 'US'])

// A VAT number split as GOBL keeps it: the country it starts with, and
// the rest; or, in a country whose numbers carry no prefix, `country`,
// the coop's, and the number whole.
const taxId = (vat: string, country: string) => {
  const m = /^([A-Z]{2})(.+)$/.exec(vat.replace(/\s/g, ''))
  return m ? { country: m[1], code: m[2] } : bare.has(country) ? { country, code: vat.replace(/\s/g, '') } : null
}

// GOBL's tax category for each levy, by the name the VAT core library
// gives it: a value-added tax its VAT; Canada's GST and HST their own, as
// GOBL's Canadian regime names them; and a provincial sales tax stacked
// on the GST, Quebec's QST and British Columbia's, Saskatchewan's and
// Manitoba's, its PST.
const categorised: Record<string, string> = { VAT: 'VAT', GST: 'GST', HST: 'HST', QST: 'PST', PST: 'PST', RST: 'PST' }

// The categories an invoice's taxes take in GOBL: its VAT's, and each
// stacked levy's by its key, with the name it prints; and, by a rate in
// thousandths of a percent, the VAT's category of a line at a rate a levy
// of the country takes as its standard, where it is not its VAT's own.
export interface Codes {
  vat: string
  stacked: Record<string, { code: string; name: string }>
  rated?: Record<number, string>
}

// A jurisdiction's categories, the build's where none is named: Quebec's
// GST and its QST as PST, Ontario's HST, France's VAT. A line's VAT takes
// the category of the levy of its country, among every province's the VAT
// library holds, whose standard rate it bears: in Canada the GST's at 5%,
// an HST's at 13%, 14% and 15%, so a Quebec coop's line delivered in
// Ontario carries its VAT as HST.
export function coded(of: string = subdivision ?? built): Codes {
  const [vat, ...more] = stack(of)
  const country = of.split('-')[0]
  const own = categorised[vat.name] ?? 'VAT'
  const rated = Object.entries(levies)
    .filter(([at]) => at === country || at.startsWith(`${country}-`))
    .map(([, [first]]) => [thousandths(first.standard), categorised[first.name] ?? 'VAT'] as const)
    .filter(([, k]) => k !== own)
  return {
    vat: own,
    stacked: Object.fromEntries(more.map((l) => [l.levy, { code: categorised[l.name] ?? l.name, name: l.name }])),
    ...(rated.length ? { rated: Object.fromEntries(rated) } : {}),
  }
}

// The category a line's VAT at `rate`, in percent, takes: the levy's whose
// standard rate it is, else its VAT's own, 0% among them.
const vatOf = (codes: Codes, rate: string) => codes.rated?.[thousandths(rate)] ?? codes.vat

// Every category a line's VAT may take: its VAT's own, and each other
// levy's of its country, Canada's GST and HST.
const vatCodes = (codes: Codes) => new Set([codes.vat, ...Object.values(codes.rated ?? {})])

// The categories UBL carries, as EN 16931 lays it out: one tax a line,
// the VAT, under which a GST or an HST travels, and no levy stacked on it.
export const vatOnly: Codes = { vat: 'VAT', stacked: {} }

// A Peppol participant: its identifier's scheme, an ISO 6523 code, `0192`
// for Norway's organisation numbers, and its id within it.
export interface Participant {
  scheme: string
  id: string
}

// Where each party receives documents, as a message delivered over Peppol
// names them.
export interface Endpoints {
  seller: Participant
  buyer: Participant
}

const inbox = (p: Participant): Inbox[] => [{ key: 'peppol', scheme: p.scheme, code: p.id }]

// The categories of a standard's taxes, each a GOBL category: its VAT by
// the category each rate takes, Canada's GST and HST apart, in the order
// of their rates, then each levy stacked on it, by the category it takes,
// its rates those of every levy in it.
function categories(s: Standard, codes: Codes, c: string): Category[] {
  const vats = new Map<string, ByRate[]>()
  for (const t of s.vat === null ? [] : s.taxed) {
    const k = vatOf(codes, t.rate)
    vats.set(k, [...(vats.get(k) ?? []), t])
  }
  const by = new Map<string, ByRate[]>()
  for (const t of s.levied ?? []) {
    const k = stackedCode(codes, t.levy)
    by.set(k, [...(by.get(k) ?? []), t])
  }
  return [...vats, ...by].map(([code, ts]) => ({
    code,
    rates: ts.map((t) => ({ base: amount(t.base, c), percent: percent(t.rate), amount: amount(t.tax, c) })),
    amount: amount(ts.reduce((n, t) => n + t.tax, 0), c),
  }))
}

// The category a stacked levy takes, refused where the jurisdiction
// stacks no such levy.
function stackedCode(codes: Codes, levy: string): string {
  const k = codes.stacked[levy]?.code
  if (!k) {
    throw new Unmapped(`the invoice bears ${levy}, which its jurisdiction does not stack on its VAT`)
  }
  return k
}

// An invoice as a GOBL invoice: `country` is the coop's, which an address
// that names none is in; `at`, each party's Peppol endpoint, where it
// travels over Peppol; `codes`, the categories its taxes take, its
// jurisdiction's, the build's where none is named, each line's VAT in the
// category of the levy whose standard rate it bears. A levy stacked on a
// line is a tax of its own beside the line's VAT, in its own category,
// and the invoice's tax is its VAT and every levy stacked on it; one
// whose lines bear a levy and that names no tax is refused, for its
// totals would leave the levy out.
export function toGobl(s: Standard, country: string, at?: Endpoints, codes: Codes = coded()): Gobl {
  const c = s.currency
  const vatted = s.vat !== null
  const borne = s.lines.findIndex((l) => l.stacked?.length)
  if (!vatted && borne !== -1) {
    throw new Unmapped(`line ${borne + 1} bears ${s.lines[borne].stacked![0].levy}, and the invoice names no tax, which every levy stacked on its VAT is counted in`)
  }
  const each = s.lines.map((l, n): GoblLine => {
    const taxes: Tax[] = [
      ...(vatted ? [{ cat: vatOf(codes, l.vat_rate), percent: percent(l.vat_rate) }] : []),
      ...(l.stacked ?? []).map((t) => ({ cat: stackedCode(codes, t.levy), percent: percent(t.rate) })),
    ]
    return {
      i: n + 1,
      quantity: l.quantity,
      item: { name: l.description, price: amount(l.unit_price, c) },
      sum: amount(l.amount, c),
      ...(taxes.length ? { taxes } : {}),
      total: amount(l.amount, c),
    }
  })
  const id = s.seller.vat ? taxId(s.seller.vat, country) : null
  const seller = id?.country ?? country
  const identities = [
    ...(s.seller.siren ? [{ type: 'SIREN', code: s.seller.siren }] : []),
    ...(s.seller.qst ? [{ type: 'QST', code: s.seller.qst }] : []),
  ]
  const cats = categories(s, codes, c)
  const taxed = s.vat ?? 0
  return {
    $schema: schema,
    type: 'standard',
    series: s.series,
    code: code(s),
    issue_date: s.issued,
    currency: c,
    supplier: {
      name: s.seller.name ?? '',
      ...(id ? { tax_id: id } : {}),
      ...(identities.length ? { identities } : {}),
      ...(s.seller.seat ? { addresses: [{ street: s.seller.seat, country: seller }] } : {}),
      ...(at ? { inboxes: inbox(at.seller) } : {}),
    },
    customer: {
      name: s.bill_to,
      ...(s.bill_address ? { addresses: [address(s.bill_address, country)] } : {}),
      ...(at ? { inboxes: inbox(at.buyer) } : {}),
    },
    lines: each,
    ...(s.due ? { payment: { terms: { due_dates: [{ date: s.due, amount: amount(s.total, c), percent: '100%' }] } } } : {}),
    totals: {
      sum: amount(s.net, c),
      total: amount(s.net, c),
      ...(vatted
        ? {
            taxes: {
              categories: cats,
              sum: amount(taxed, c),
            },
            tax: amount(taxed, c),
          }
        : {}),
      total_with_tax: amount(s.total, c),
      payable: amount(s.total, c),
    },
    ...(s.label ? { notes: [{ key: 'general', text: s.label }] } : {}),
  }
}

// Why a GOBL invoice cannot be read exactly.
export class Unmapped extends Error {}

const read = <T>(what: string, f: () => T): T => {
  try {
    return f()
  } catch (e) {
    throw new Unmapped(`${what}: ${(e as Error).message}`)
  }
}

// What the invoice keeps of each party and of its address: the buyer's
// name and its billed address as lines; the seller's name, VAT number,
// SIREN and seat, its street.
const keeps = {
  customer: { party: ['name', 'addresses'], address: ['street', 'street_extra', 'code', 'locality', 'country'] },
  supplier: { party: ['name', 'tax_id', 'identities', 'addresses'], address: ['street', 'country'] },
}

// Whether a value holds anything: text, or a part that does.
const holds = (v: unknown): boolean =>
  Array.isArray(v) ? v.some(holds) : typeof v === 'object' && v !== null ? Object.values(v).some(holds) : v !== undefined && v !== null && v !== ''

// A part refused by its path where it holds a value beyond what the
// invoice keeps of it.
function beyond(part: object, kept: string[], at: string) {
  for (const [key, v] of Object.entries(part)) {
    if (!kept.includes(key) && holds(v)) {
      throw new Unmapped(`${at} ${key} is kept by no field of the invoice`)
    }
  }
}

const named = (ids: { type?: string; code?: string; scheme?: string }[]) =>
  ids.map((i) => [i.type ?? i.scheme, i.code].filter(Boolean).join(i.scheme ? ':' : ' ')).join(', ')

// What a party holds, said as a refusal names it.
const what = (p: Party, key: string): string =>
  key === 'tax_id'
    ? `VAT number, ${p.tax_id?.country}${p.tax_id?.code ?? ''},`
    : key === 'identities'
      ? `identity, ${named(p.identities ?? [])},`
      : key === 'inboxes'
        ? `Peppol endpoint, ${named(p.inboxes ?? [])},`
        : key

// A party's address as the invoice keeps it, or none, refused by its path
// where the party holds what the invoice keeps no field for: a value the
// invoice does not keep of it, a second address, a part of its address
// beyond what the invoice keeps, or an address in a country but `home`.
// Of its identities it keeps one of each kind `known` names, the seller's
// SIREN and, where its jurisdiction stacks the QST, its QST number.
function kept(p: Party, role: 'customer' | 'supplier', home: string, known: readonly string[] = ['SIREN']): Address | undefined {
  const no = (said: string) => new Unmapped(`its ${role}'s ${said} is kept by no field of the invoice`)
  for (const [key, v] of Object.entries(p)) {
    if (!keeps[role].party.includes(key) && holds(v)) {
      throw no(what(p, key))
    }
  }
  const ones = known.map((k) => p.identities?.findIndex((i) => i.type === k) ?? -1)
  const others = (p.identities ?? []).filter((i, n) => !ones.includes(n) && holds(i))
  if (others.length) {
    throw no(`identity, ${named(others)},`)
  }
  const [address, ...more] = p.addresses ?? []
  if (more.some(holds)) {
    throw no('second address')
  }
  for (const [key, v] of Object.entries(address ?? {})) {
    if (!keeps[role].address.includes(key) && holds(v)) {
      throw no(`address's ${key}, ${v},`)
    }
  }
  if (address?.country && address.country !== home) {
    throw new Unmapped(`its ${role}'s address is in ${address.country}, and the invoice keeps one in ${home}`)
  }
  return address
}

// What the invoice keeps of a line: its quantity, its item's name and
// price, its sum, its VAT and each levy stacked on it, and its total,
// which is its sum.
const keepsLine = { line: ['i', 'quantity', 'item', 'sum', 'taxes', 'total'], item: ['name', 'price'], tax: ['cat', 'percent'] }

// A line refused by its path where it holds what the invoice keeps no
// field for: a value of it or of its item beyond what the invoice keeps,
// a tax in a category but its VAT's and its stacked levies', `taken`, or a
// part of a tax beyond its rate.
function lined(l: GoblLine, at: string, taken: readonly string[]) {
  const no = (said: string) => new Unmapped(`${at}'s ${said} is kept by no field of the invoice`)
  for (const [key, v] of Object.entries(l)) {
    if (!keepsLine.line.includes(key) && holds(v)) {
      throw no(key)
    }
  }
  for (const [key, v] of Object.entries(l.item)) {
    if (!keepsLine.item.includes(key) && holds(v)) {
      throw no(`item's ${key}`)
    }
  }
  for (const t of l.taxes ?? []) {
    if (!taken.includes(t.cat) && holds(t)) {
      throw new Unmapped(`${at} carries a tax, ${[t.cat, t.percent].filter(Boolean).join(' at ')}, the invoice keeps no field for`)
    }
    for (const [key, v] of Object.entries(t)) {
      if (!keepsLine.tax.includes(key) && holds(v)) {
        throw no(`VAT's ${key}`)
      }
    }
  }
}

// A GOBL invoice as the invoice it carries, exactly or not at all: each
// line's amount its quantity times its unit price with no rounding, its
// net their sum, its VAT and each levy stacked on it each line's at its
// rate rounded alone by `mode`, the coop's, as the notary counts it, and
// its total the three; every other amount it states, its taxes by
// category and rate, its total without tax, what is payable and when,
// judged against them; a price past the currency's decimals, an amount
// that says other than its lines and a credit note are refused, with why,
// and nothing is rounded. So is what a line holds that the invoice keeps
// no field for, a tax in a category but its VAT's and its stacked
// levies' among it, by `lined`, a line's total that is not its sum, a
// line numbered other than its place, from 1, a line carrying VAT, or
// none, where its invoice names none, or names it, a line bearing a levy
// stacked on its VAT where its invoice names no tax, and a line taxed
// twice in one category; what a party holds that the invoice keeps no field
// for, by `kept`: `country` is the coop's, which the billed address is
// in; and what its payment terms and notes hold beyond its one due day,
// due whole, and its one general note, what it bills for. `codes` are the
// categories its taxes take, its jurisdiction's, the build's where none
// is named: Quebec's GST and its QST, as PST, which it reads as the QST,
// and Canada's GST and HST, each read as a line's VAT and judged apart, a
// line bearing both refused, and one whose VAT is in a category other than
// the one its rate's levy takes, 13% under GST.
export function fromGobl(doc: Gobl, mode: Rounding, country: string, codes: Codes = coded()): Standard {
  if (doc.$schema !== schema) {
    throw new Unmapped(`it is not a GOBL invoice, ${schema}`)
  }
  if (doc.type !== 'standard') {
    throw new Unmapped(`it is a ${doc.type}, and only an invoice is read`)
  }
  const c = doc.currency
  const vatted = doc.totals.tax !== undefined
  // Each stacked category, the levy it is read as, and its name.
  const levyOf = new Map(Object.entries(codes.stacked).map(([levy, k]) => [k.code, { levy, name: k.name }]))
  const vatting = vatCodes(codes)
  const taken = [...vatting, ...levyOf.keys()]
  const carried = doc.lines.map((l, n): Carried => {
    const at = `line ${n + 1}`
    if (holds(l.i) && l.i !== n + 1) {
      throw new Unmapped(`${at} is numbered ${l.i}, and the invoice numbers its lines from 1 in their order`)
    }
    const unit_price = read(`${at}'s price`, () => minor(l.item.price, c))
    const sum = read(`${at}'s sum`, () => minor(l.sum, c))
    const quantity = read(`${at}'s quantity`, () => plain(l.quantity))
    const made = times(unit_price, quantity, mode)
    if (!made.exact || made.amount !== sum) {
      throw new Unmapped(`${at}'s sum, ${l.sum}, is not its quantity, ${l.quantity}, times its price, ${l.item.price}, exactly`)
    }
    lined(l, at, taken)
    if (read(`${at}'s total`, () => minor(l.total, c)) !== sum) {
      throw new Unmapped(`${at}'s total, ${l.total}, is not its sum, ${l.sum}`)
    }
    const vat = (l.taxes ?? []).filter((t) => vatting.has(t.cat))
    if (vat.length > 1) {
      const other = vat.find((t) => t.cat !== vat[0].cat)
      throw new Unmapped(other
        ? `${at} bears both the ${vat[0].cat} and the ${other.cat}, and a line bears one of them`
        : `${at} is taxed twice by ${vat[0].cat}`)
    }
    // A line carries VAT, at a rate, exactly where its invoice names VAT:
    // an untaxed line is never read as one at 0%, nor one at 0% as untaxed.
    const [own] = vat
    if (vatted && !own) {
      throw new Unmapped(`${at} carries no VAT, and the invoice names VAT, which every line of it carries at its rate`)
    }
    if (!vatted && own) {
      throw new Unmapped(`${at} carries VAT${own.percent ? ` at ${own.percent}` : ''}, and the invoice names no VAT`)
    }
    if (own && !holds(own.percent)) {
      throw new Unmapped(`${at}'s VAT names no rate`)
    }
    const vat_rate = own ? read(`${at}'s VAT`, () => rate(own.percent ?? '')) : '0'
    if (own && own.cat !== vatOf(codes, vat_rate)) {
      throw new Unmapped(`${at} carries its VAT at ${percent(vat_rate)} as ${own.cat}, and a line at that rate bears the ${vatOf(codes, vat_rate)}`)
    }
    const stacked = (l.taxes ?? []).filter((t) => !vatting.has(t.cat) && holds(t)).map((t) => {
      const { levy, name } = levyOf.get(t.cat)!
      if (!holds(t.percent)) {
        throw new Unmapped(`${at}'s ${name} names no rate`)
      }
      return { levy, rate: read(`${at}'s ${name}`, () => rate(t.percent ?? '')) }
    })
    const twice = stacked.find((t, i) => stacked.findIndex((u) => u.levy === t.levy) !== i)
    if (twice) {
      throw new Unmapped(`${at} is taxed twice by ${codes.stacked[twice.levy].name}`)
    }
    // A levy stacked on a line is counted in the invoice's tax, so a line
    // bearing one where its invoice names no tax is never read as untaxed.
    if (!vatted && stacked.length) {
      throw new Unmapped(`${at} carries the ${codes.stacked[stacked[0].levy].name}, and the invoice names no tax, which every levy stacked on its VAT is counted in`)
    }
    return {
      description: l.item.name,
      quantity,
      unit_price,
      amount: sum,
      vat_rate,
      ...(stacked.length ? { stacked } : {}),
    }
  })
  const net = carried.reduce((s, l) => s + l.amount, 0)
  if (read('its sum', () => minor(doc.totals.sum, c)) !== net) {
    throw new Unmapped(`its sum, ${doc.totals.sum}, is not its lines', ${amount(net, c)}`)
  }
  // Each tax by rate as its lines make it, each line's rounded alone: the
  // VAT, then each levy stacked on it, by its key.
  const by = new Map<string, { base: number; tax: number }>()
  const levies = new Map<string, Map<string, { base: number; tax: number }>>()
  const add = (to: Map<string, { base: number; tax: number }>, r: string, base: number) => {
    const t = to.get(r) ?? { base: 0, tax: 0 }
    to.set(r, { base: t.base + base, tax: t.tax + tax(base, r, mode) })
  }
  for (const l of carried) {
    add(by, l.vat_rate, l.amount)
    for (const s of l.stacked ?? []) {
      add(levies.get(s.levy) ?? levies.set(s.levy, new Map()).get(s.levy)!, s.rate, l.amount)
    }
  }
  const summed = (m: Map<string, { tax: number }>) => [...m.values()].reduce((s, r) => s + r.tax, 0)
  const counted = summed(by)
  const piled = [...levies.values()].reduce((s, m) => s + summed(m), 0)
  const stacking = levies.size > 0
  const taxes = vatted ? read('its tax', () => minor(doc.totals.tax ?? '', c)) : null
  if (taxes !== null && taxes !== counted + piled) {
    throw new Unmapped(stacking
      ? `its tax, ${doc.totals.tax}, is not its lines' VAT and the levies stacked on it each rounded alone, ${amount(counted + piled, c)}`
      : `its VAT, ${doc.totals.tax}, is not its lines' VAT each rounded alone, ${amount(counted, c)}`)
  }
  if (taxes === null && counted !== 0) {
    throw new Unmapped('its lines are taxed and it names no VAT')
  }
  const vat = taxes
  const total = read('its total', () => minor(doc.totals.total_with_tax, c))
  if (total !== net + (taxes ?? 0)) {
    throw new Unmapped(`its total, ${doc.totals.total_with_tax}, is not its sum and its ${stacking ? 'taxes' : 'VAT'}, ${amount(net + (taxes ?? 0), c)}`)
  }
  // Every other amount it states is judged against what its lines make,
  // never set aside.
  const says = (what: string, written: string | undefined, made: number) => {
    if (written === undefined || read(what, () => minor(written, c)) !== made) {
      throw new Unmapped(`${what}, ${written ?? 'none'}, is not its lines', ${amount(made, c)}`)
    }
  }
  says('its total without VAT', doc.totals.total, net)
  says('its payable amount', doc.totals.payable, total)
  const dues = doc.payment?.terms?.due_dates ?? []
  if (dues.length > 1) {
    throw new Unmapped(`it is due on ${dues.length} days, and the invoice keeps one`)
  }
  beyond(doc.payment ?? {}, ['terms'], "its payment's")
  beyond(doc.payment?.terms ?? {}, ['due_dates'], "its payment terms'")
  const [owed] = dues
  if (owed !== undefined && holds(owed)) {
    beyond(owed, ['date', 'amount', 'percent'], "its due date's")
    if (!holds(owed.date)) {
      throw new Unmapped('it is due on no day, and the invoice keeps the day it is due')
    }
    if (owed.amount !== undefined) {
      says(`its amount due ${owed.date}`, owed.amount, total)
    }
    if (holds(owed.percent) && read(`its percent due ${owed.date}`, () => rate(owed.percent ?? '')) !== '100') {
      throw new Unmapped(`its percent due ${owed.date}, ${owed.percent}, is not the whole, 100%, and the invoice is due whole on one day`)
    }
  }
  const listing = doc.totals.taxes
  if (taxes === null && listing !== undefined) {
    throw new Unmapped('it lists taxes by rate and names no VAT')
  }
  if (taxes !== null) {
    const categories = listing?.categories ?? []
    const other = categories.find((k) => !taken.includes(k.code))
    if (other) {
      throw new Unmapped(`it carries a tax, ${other.code}, the invoice keeps no field for`)
    }
    const vats = categories.filter((k) => vatting.has(k.code))
    const again = vats.find((k, i) => vats.findIndex((u) => u.code === k.code) !== i)
    if (again) {
      throw new Unmapped(`it lists its ${again.code} twice`)
    }
    if (!vats.length) {
      throw new Unmapped('it lists no VAT by rate')
    }
    // A category's rates, each one its lines carry, once, its base those
    // lines' sum and its tax their tax, every rate its lines carry listed.
    const judged = (cat: Category, lined: Map<string, { base: number; tax: number }>, word: string) => {
      says(`its ${word} category's amount`, cat.amount, summed(lined))
      const listed = new Set<string>()
      for (const r of cat.rates) {
        const p = read(`its ${word} rate, ${r.percent},`, () => rate(r.percent ?? '0%'))
        const at = lined.get(p)
        if (!at) {
          throw new Unmapped(`its ${word} at ${percent(p)} is at a rate none of its lines carry`)
        }
        if (listed.has(p)) {
          throw new Unmapped(`its ${word} at ${percent(p)} is listed twice`)
        }
        listed.add(p)
        says(`its base at ${percent(p)}`, r.base, at.base)
        says(`its ${word} at ${percent(p)}`, r.amount, at.tax)
      }
      const unlisted = [...lined.keys()].find((p) => !listed.has(p))
      if (unlisted !== undefined) {
        throw new Unmapped(`its lines carry ${word} at ${percent(unlisted)}, and it lists no ${word} at that rate`)
      }
    }
    // Its VAT by the category each rate takes, Canada's GST and HST each
    // judged apart, each one its lines carry listed.
    const byCode = new Map<string, Map<string, { base: number; tax: number }>>()
    for (const [r, t] of by) {
      const k = vatOf(codes, r)
      byCode.set(k, (byCode.get(k) ?? new Map()).set(r, t))
    }
    for (const k of vats) {
      const lined = byCode.get(k.code)
      if (!lined) {
        throw new Unmapped(`it lists its ${k.code}, and none of its lines carry it`)
      }
      judged(k, lined, k.code)
    }
    const unlisted = [...byCode.keys()].find((k) => !vats.some((v) => v.code === k))
    if (unlisted) {
      throw new Unmapped(`its lines carry the ${unlisted}, and it lists no ${unlisted} by rate`)
    }
    says("its taxes' sum", listing?.sum, taxes)
    for (const [code, { levy, name }] of levyOf) {
      const cats = categories.filter((k) => k.code === code)
      if (cats.length > 1) {
        throw new Unmapped(`it lists its ${name} twice`)
      }
      const lined = levies.get(levy)
      if (lined && !cats.length) {
        throw new Unmapped(`its lines carry the ${name}, and it lists no ${name} by rate`)
      }
      if (cats.length) {
        judged(cats[0], lined ?? new Map(), name)
      }
    }
  }
  const supplier = doc.supplier
  const customer = doc.customer
  if (!customer?.name) {
    throw new Unmapped('it bills no one: its customer has no name')
  }
  const billed = kept(customer, 'customer', country)
  const seat = kept(supplier, 'supplier', supplier.tax_id?.country ?? country, ['SIREN', ...(codes.stacked.qst ? ['QST'] : [])])
  const [note, ...more] = (doc.notes ?? []).filter(holds)
  if (more.length) {
    throw new Unmapped(`it carries ${more.length + 1} notes, and the invoice keeps one, what it bills for`)
  }
  if (note !== undefined) {
    beyond(note, ['key', 'text'], "its note's")
    if (note.key !== 'general') {
      throw new Unmapped(`its note is ${note.key ? `a ${note.key} note` : 'under no key'}, and the invoice keeps only a general one, what it bills for`)
    }
  }
  const byRate = <T>(m: Map<string, T>) => [...m].sort(([a], [b]) => thousandths(a) - thousandths(b))
  const levied = [...levies]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([levy, m]) => byRate(m).map(([r, t]) => ({ levy, rate: r, ...t })))
  const registered = supplier.tax_id
  const qst = supplier.identities?.find((i) => i.type === 'QST')?.code
  return {
    id: doc.series ? `${doc.series}-${doc.code}` : doc.code,
    series: doc.series ?? '',
    issued: doc.issue_date,
    due: owed?.date || null,
    currency: c,
    bill_to: customer.name,
    bill_address: billed ? lines(billed) || null : null,
    label: note?.text ?? '',
    lines: carried,
    taxed: vat === null ? [] : byRate(by).map(([r, t]) => ({ rate: r, ...t })),
    ...(levied.length ? { levied } : {}),
    net,
    vat,
    total,
    seller: {
      name: supplier.name || null,
      vat: registered?.code ? (bare.has(registered.country) ? registered.code : `${registered.country}${registered.code}`) : null,
      siren: supplier.identities?.find((i) => i.type === 'SIREN')?.code ?? null,
      seat: seat?.street ?? null,
      ...(qst ? { qst } : {}),
    },
  }
}
