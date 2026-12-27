// The invoice to and from GOBL, a pure mapping with no I/O: an issued
// invoice as a GOBL `bill/invoice`, and a GOBL invoice read back exactly,
// refused with why where it cannot be. The ledger never stores GOBL's
// shape; a shell or an importer passes through here at the edge.

import { hundredths, type Rounding } from '@cella/org-db'
import { address, amount, lines, minor, percent, plain, rate, schema, tax, times, type Inbox, type Invoice as Gobl, type Line as GoblLine } from '@cella/org-gobl'
import type { Printed } from '../invoice.ts'
import type { Address, Party } from '@cella/org-gobl'

// A line as a standard carries it: its quantity and VAT rate in percent as
// plain decimals, `2.5` and `5.5`, its unit price and amount in minor
// units of the invoice's currency.
export interface Carried {
  description: string
  quantity: string
  unit_price: number
  amount: number
  vat_rate: string
}

// The seller as a standard carries it: its legal name, VAT number, SIREN
// and seat. Its form, capital and trade register are printed on the PDF
// and carried by no field of GOBL's.
export interface Selling {
  name: string | null
  vat: string | null
  siren: string | null
  seat: string | null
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
  taxed: { rate: string; base: number; tax: number }[]
  net: number
  vat: number | null
  total: number
  seller: Selling
}

// An issued invoice, as its PDF prints it, as a standard carries it. A
// void is a fact about it, posted as a credit note, and not carried.
export function standard(p: Printed): Standard {
  const i = p.invoice
  return {
    id: i.id,
    series: i.series,
    issued: i.issued,
    due: i.due,
    currency: i.currency,
    bill_to: i.bill_to,
    bill_address: i.bill_address,
    label: i.label,
    lines: i.lines.map((l) => ({ description: l.description, quantity: plain(l.quantity), unit_price: l.unit_price, amount: l.amount, vat_rate: plain(l.vat_rate) })),
    taxed: i.vat === null ? [] : p.taxed.map((t) => ({ rate: plain(t.rate), base: t.base, tax: t.tax })),
    net: i.net,
    vat: i.vat,
    total: i.total,
    seller: { name: p.seller.name, vat: p.seller.vat, siren: p.seller.siren, seat: p.seller.seat },
  }
}

// The number within its series: `0044` of `F-2026-0044`.
const code = (s: Standard) => (s.id.startsWith(`${s.series}-`) ? s.id.slice(s.series.length + 1) : s.id)

// A VAT number split as GOBL keeps it: the country it starts with, and
// the rest.
const taxId = (vat: string) => {
  const m = /^([A-Z]{2})(.+)$/.exec(vat.replace(/\s/g, ''))
  return m ? { country: m[1], code: m[2] } : null
}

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

// An invoice as a GOBL invoice: `country` is the coop's, which an address
// that names none is in; `at`, each party's Peppol endpoint, where it
// travels over Peppol.
export function toGobl(s: Standard, country: string, at?: Endpoints): Gobl {
  const c = s.currency
  const vatted = s.vat !== null
  const each = s.lines.map(
    (l, n): GoblLine => ({
      i: n + 1,
      quantity: l.quantity,
      item: { name: l.description, price: amount(l.unit_price, c) },
      sum: amount(l.amount, c),
      ...(vatted ? { taxes: [{ cat: 'VAT', percent: percent(l.vat_rate) }] } : {}),
      total: amount(l.amount, c),
    }),
  )
  const id = s.seller.vat ? taxId(s.seller.vat) : null
  const seller = id?.country ?? country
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
      ...(s.seller.siren ? { identities: [{ type: 'SIREN', code: s.seller.siren }] } : {}),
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
              categories: [
                {
                  code: 'VAT',
                  rates: s.taxed.map((t) => ({ base: amount(t.base, c), percent: percent(t.rate), amount: amount(t.tax, c) })),
                  amount: amount(s.vat ?? 0, c),
                },
              ],
              sum: amount(s.vat ?? 0, c),
            },
            tax: amount(s.vat ?? 0, c),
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
function kept(p: Party, role: 'customer' | 'supplier', home: string): Address | undefined {
  const no = (said: string) => new Unmapped(`its ${role}'s ${said} is kept by no field of the invoice`)
  for (const [key, v] of Object.entries(p)) {
    if (!keeps[role].party.includes(key) && holds(v)) {
      throw no(what(p, key))
    }
  }
  const siren = p.identities?.findIndex((i) => i.type === 'SIREN') ?? -1
  const others = (p.identities ?? []).filter((i, n) => n !== siren && holds(i))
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
// price, its sum, its VAT and its total, which is its sum.
const keepsLine = { line: ['i', 'quantity', 'item', 'sum', 'taxes', 'total'], item: ['name', 'price'], tax: ['cat', 'percent'] }

// A line refused by its path where it holds what the invoice keeps no
// field for: a value of it or of its item beyond what the invoice keeps,
// a tax but VAT, or a part of its VAT beyond its rate.
function lined(l: GoblLine, at: string) {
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
    if (t.cat !== 'VAT' && holds(t)) {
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
// net their sum, its VAT each line's at its rate rounded alone by `mode`,
// the coop's, as the notary counts it, and its total the two; every other
// amount it states, its VAT by rate, its total without VAT, what is
// payable and when, judged against them; a price past the currency's
// decimals, an amount that says other than its lines and a credit note
// are refused, with why, and nothing is rounded. So is what a line holds
// that the invoice keeps no field for, a tax but VAT among it, by
// `lined`, a line's total that is not its sum, a line numbered other
// than its place, from 1, and a line carrying VAT, or none, where its
// invoice names none, or names it; what a party holds
// that the invoice keeps no field for, by `kept`: `country` is the
// coop's, which the billed address is in; and what its payment terms and
// notes hold beyond its one due day, due whole, and its one general note,
// what it bills for.
export function fromGobl(doc: Gobl, mode: Rounding, country: string): Standard {
  if (doc.$schema !== schema) {
    throw new Unmapped(`it is not a GOBL invoice, ${schema}`)
  }
  if (doc.type !== 'standard') {
    throw new Unmapped(`it is a ${doc.type}, and only an invoice is read`)
  }
  const c = doc.currency
  const vatted = doc.totals.tax !== undefined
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
    lined(l, at)
    if (read(`${at}'s total`, () => minor(l.total, c)) !== sum) {
      throw new Unmapped(`${at}'s total, ${l.total}, is not its sum, ${l.sum}`)
    }
    const vat = (l.taxes ?? []).filter((t) => t.cat === 'VAT')
    if (vat.length > 1) {
      throw new Unmapped(`${at} is taxed twice by VAT`)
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
    return { description: l.item.name, quantity, unit_price, amount: sum, vat_rate: own ? read(`${at}'s VAT`, () => rate(own.percent ?? '')) : '0' }
  })
  const net = carried.reduce((s, l) => s + l.amount, 0)
  if (read('its sum', () => minor(doc.totals.sum, c)) !== net) {
    throw new Unmapped(`its sum, ${doc.totals.sum}, is not its lines', ${amount(net, c)}`)
  }
  const by = new Map<string, { base: number; tax: number }>()
  for (const l of carried) {
    const r = by.get(l.vat_rate) ?? { base: 0, tax: 0 }
    by.set(l.vat_rate, { base: r.base + l.amount, tax: r.tax + tax(l.amount, l.vat_rate, mode) })
  }
  const counted = [...by.values()].reduce((s, r) => s + r.tax, 0)
  const vat = vatted ? read('its tax', () => minor(doc.totals.tax ?? '', c)) : null
  if (vat !== null && vat !== counted) {
    throw new Unmapped(`its VAT, ${doc.totals.tax}, is not its lines' VAT each rounded alone, ${amount(counted, c)}`)
  }
  if (vat === null && counted !== 0) {
    throw new Unmapped('its lines are taxed and it names no VAT')
  }
  const total = read('its total', () => minor(doc.totals.total_with_tax, c))
  if (total !== net + (vat ?? 0)) {
    throw new Unmapped(`its total, ${doc.totals.total_with_tax}, is not its sum and its VAT, ${amount(net + (vat ?? 0), c)}`)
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
  const taxes = doc.totals.taxes
  if (vat === null && taxes !== undefined) {
    throw new Unmapped('it lists taxes by rate and names no VAT')
  }
  if (vat !== null) {
    const categories = taxes?.categories ?? []
    const other = categories.find((k) => k.code !== 'VAT')
    if (other) {
      throw new Unmapped(`it carries a tax, ${other.code}, the invoice keeps no field for`)
    }
    if (categories.length !== 1) {
      throw new Unmapped(categories.length ? 'it lists its VAT twice' : 'it lists no VAT by rate')
    }
    const [cat] = categories
    says("its VAT category's amount", cat.amount, vat)
    says("its taxes' sum", taxes?.sum, vat)
    const listed = new Set<string>()
    for (const r of cat.rates) {
      const p = read(`its VAT rate, ${r.percent},`, () => rate(r.percent ?? '0%'))
      const lined = by.get(p)
      if (!lined) {
        throw new Unmapped(`its VAT at ${percent(p)} is at a rate none of its lines carry`)
      }
      if (listed.has(p)) {
        throw new Unmapped(`its VAT at ${percent(p)} is listed twice`)
      }
      listed.add(p)
      says(`its base at ${percent(p)}`, r.base, lined.base)
      says(`its VAT at ${percent(p)}`, r.amount, lined.tax)
    }
    const unlisted = [...by.keys()].find((p) => !listed.has(p))
    if (unlisted !== undefined) {
      throw new Unmapped(`its lines carry VAT at ${percent(unlisted)}, and it lists no VAT at that rate`)
    }
  }
  const supplier = doc.supplier
  const customer = doc.customer
  if (!customer?.name) {
    throw new Unmapped('it bills no one: its customer has no name')
  }
  const billed = kept(customer, 'customer', country)
  const seat = kept(supplier, 'supplier', supplier.tax_id?.country ?? country)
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
    taxed: vat === null ? [] : [...by].sort(([a], [b]) => hundredths(a) - hundredths(b)).map(([r, t]) => ({ rate: r, ...t })),
    net,
    vat,
    total,
    seller: {
      name: supplier.name || null,
      vat: supplier.tax_id?.code ? `${supplier.tax_id.country}${supplier.tax_id.code}` : null,
      siren: supplier.identities?.find((i) => i.type === 'SIREN')?.code ?? null,
      seat: seat?.street ?? null,
    },
  }
}
