// A GOBL invoice to and from UBL 2.1, as EN 16931 and Peppol BIS Billing
// 3.0 lay an invoice out, which Norway's EHF Billing 3.0 is: a standard to
// a standard, pure, with no I/O, the parts of GOBL's invoice that
// `invoice.ts` holds and nothing else. A UBL invoice that names what GOBL's
// parts here cannot hold, such as an allowance or a charge, is refused
// with why, never read in part.

import { schema, type Address, type Invoice, type Line, type Party } from './invoice.ts'
import { plain, rate } from './index.ts'
import { all, at, read, text, write, type Element, type Node } from './xml.ts'

// EN 16931 as Peppol BIS Billing 3.0 profiles it, and its billing process.
export const customization = 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0'
export const profile = 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0'

const ns = {
  xmlns: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
  'xmlns:cac': 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
  'xmlns:cbc': 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
}

const cbc = (name: string, value: string | undefined, attrs?: Record<string, string>): Node | null =>
  value === undefined || value === '' ? null : { name: `cbc:${name}`, text: value, ...(attrs ? { attrs } : {}) }
const cac = (name: string, ...children: (Node | null | undefined)[]): Node | null =>
  children.some((c) => !!c) ? { name: `cac:${name}`, children } : null

// A VAT category by EN 16931's code: S at a rate above nothing, Z at
// nothing, O where the document is not subject to VAT.
const category = (percent: string | undefined): string => (percent === undefined ? 'O' : plain(percent.replace('%', '')) === '0' ? 'Z' : 'S')

const taxCategory = (name: string, percent: string | undefined) =>
  cac(name, cbc('ID', category(percent)), percent === undefined ? null : cbc('Percent', rate(percent)), cac('TaxScheme', cbc('ID', 'VAT')))

const postal = (a: Address | undefined) =>
  a
    ? cac(
        'PostalAddress',
        cbc('StreetName', a.street),
        cbc('AdditionalStreetName', a.street_extra),
        cbc('CityName', a.locality),
        cbc('PostalZone', a.code),
        cac('Country', cbc('IdentificationCode', a.country)),
      )
    : null

const party = (p: Party): Node | null => {
  const inbox = p.inboxes?.[0]
  const siren = p.identities?.find((i) => i.type === 'SIREN')
  return cac(
    'Party',
    inbox ? cbc('EndpointID', inbox.code, inbox.scheme ? { schemeID: inbox.scheme } : undefined) : null,
    postal(p.addresses?.[0]),
    p.tax_id?.code ? cac('PartyTaxScheme', cbc('CompanyID', `${p.tax_id.country}${p.tax_id.code}`), cac('TaxScheme', cbc('ID', 'VAT'))) : null,
    cac('PartyLegalEntity', cbc('RegistrationName', p.name), siren ? cbc('CompanyID', siren.code, { schemeID: '0002' }) : null),
  )
}

// A GOBL invoice as a UBL invoice, its amounts as GOBL wrote them, each
// with its currency.
export function toUbl(doc: Invoice): string {
  const c = { currencyID: doc.currency }
  const vat = doc.totals.taxes?.categories.find((k) => k.code === 'VAT')
  const due = doc.payment?.terms?.due_dates?.[0]?.date
  const general = doc.notes?.find((n) => n.key === 'general')?.text
  return write({
    name: 'Invoice',
    attrs: ns,
    children: [
      cbc('CustomizationID', customization),
      cbc('ProfileID', profile),
      cbc('ID', doc.series ? `${doc.series}-${doc.code}` : doc.code),
      cbc('IssueDate', doc.issue_date),
      cbc('DueDate', due),
      cbc('InvoiceTypeCode', '380'),
      cbc('Note', general),
      cbc('DocumentCurrencyCode', doc.currency),
      cac('AccountingSupplierParty', party(doc.supplier)),
      doc.customer ? cac('AccountingCustomerParty', party(doc.customer)) : null,
      {
        name: 'cac:TaxTotal',
        children: [
          cbc('TaxAmount', doc.totals.tax ?? amountZero(doc.totals.sum), c),
          ...(vat
            ? vat.rates.map((r) => cac('TaxSubtotal', cbc('TaxableAmount', r.base, c), cbc('TaxAmount', r.amount, c), taxCategory('TaxCategory', r.percent)))
            : [cac('TaxSubtotal', cbc('TaxableAmount', doc.totals.sum, c), cbc('TaxAmount', amountZero(doc.totals.sum), c), taxCategory('TaxCategory', undefined))]),
        ],
      },
      cac(
        'LegalMonetaryTotal',
        cbc('LineExtensionAmount', doc.totals.sum, c),
        cbc('TaxExclusiveAmount', doc.totals.total, c),
        cbc('TaxInclusiveAmount', doc.totals.total_with_tax, c),
        cbc('PayableAmount', doc.totals.payable, c),
      ),
      ...doc.lines.map((l) => {
        const percent = l.taxes?.find((t) => t.cat === 'VAT')?.percent
        return cac(
          'InvoiceLine',
          cbc('ID', String(l.i)),
          cbc('InvoicedQuantity', l.quantity, { unitCode: 'C62' }),
          cbc('LineExtensionAmount', l.sum, c),
          cac('Item', cbc('Name', l.item.name), taxCategory('ClassifiedTaxCategory', l.taxes ? (percent ?? '0%') : undefined)),
          cac('Price', cbc('PriceAmount', l.item.price, c)),
        )
      }),
    ],
  })
}

// Nothing, written with as many decimals as `like`.
function amountZero(like: string): string {
  const places = like.includes('.') ? like.length - like.indexOf('.') - 1 : 0
  return places ? `0.${'0'.repeat(places)}` : '0'
}

// Why a UBL invoice cannot be read into GOBL's parts.
export class Unread extends Error {}

const need = (e: Element | undefined, ...path: string[]): string => {
  const v = text(e, ...path)
  if (v === undefined || v.trim() === '') {
    throw new Unread(`it has no ${path.join('/')}`)
  }
  return v.trim()
}

// What a UBL invoice may hold that these parts carry, at every depth: an
// element's children by name, each a leaf (`true`) or the children it may
// hold in turn. An element holding a value that is on no list is refused
// by its path, never dropped; one named here twice is refused but those
// `many` names.
type Shape = { [name: string]: Shape | true }

const vatScheme: Shape = { TaxScheme: { ID: true } }
const taxCategoryShape: Shape = { ID: true, Percent: true, ...vatScheme }
const partyShape: Shape = {
  EndpointID: true,
  PartyName: { Name: true },
  PostalAddress: { StreetName: true, AdditionalStreetName: true, CityName: true, PostalZone: true, Country: { IdentificationCode: true } },
  PartyTaxScheme: { CompanyID: true, ...vatScheme },
  PartyLegalEntity: { RegistrationName: true, CompanyID: true },
}
const invoiceShape: Shape = {
  UBLVersionID: true,
  CustomizationID: true,
  ProfileID: true,
  ID: true,
  IssueDate: true,
  DueDate: true,
  InvoiceTypeCode: true,
  Note: true,
  DocumentCurrencyCode: true,
  AccountingSupplierParty: { Party: partyShape },
  AccountingCustomerParty: { Party: partyShape },
  PaymentTerms: { PaymentDueDate: true },
  TaxTotal: { TaxAmount: true, TaxSubtotal: { TaxableAmount: true, TaxAmount: true, TaxCategory: taxCategoryShape } },
  LegalMonetaryTotal: {
    LineExtensionAmount: true,
    TaxExclusiveAmount: true,
    TaxInclusiveAmount: true,
    PayableAmount: true,
    AllowanceTotalAmount: true,
    ChargeTotalAmount: true,
    PrepaidAmount: true,
    PayableRoundingAmount: true,
  },
  InvoiceLine: {
    ID: true,
    InvoicedQuantity: true,
    LineExtensionAmount: true,
    Item: { Name: true, Description: true, ClassifiedTaxCategory: taxCategoryShape },
    Price: { PriceAmount: true, BaseQuantity: true },
  },
}
const many = new Set(['TaxSubtotal', 'InvoiceLine'])

// Whether an element holds a value: text, or a child that holds one.
const holds = (e: Element): boolean => e.text.trim() !== '' || e.children.some(holds)

// Each child of `e` judged against `shape`, by its path from the root, a
// repeated one numbered from 1.
function judge(e: Element, shape: Shape, path: string) {
  const counted = new Map<string, number>()
  for (const c of e.children) {
    const n = (counted.get(c.name) ?? 0) + 1
    counted.set(c.name, n)
    const here = `${path}${path ? '/' : ''}${c.name}${many.has(c.name) ? `[${n}]` : ''}`
    const inner = shape[c.name]
    if (inner === undefined || (inner === true && c.children.some(holds))) {
      if (holds(c)) {
        throw new Unread(`it holds ${here}, which cella does not read from an invoice`)
      }
    } else if (n > 1 && !many.has(c.name)) {
      throw new Unread(`it holds ${here} more than once, and cella reads one`)
    } else if (inner !== true) {
      judge(c, inner, here)
    }
  }
}

const invoiceNamespace = ns.xmlns

// A tax category as EN 16931 codes it, refused where it is not one these
// parts hold, S at a rate above nothing, Z at nothing and O at none, or
// its scheme is not VAT.
const judgeCategory = (e: Element | undefined, where: string) => {
  if (!e) {
    return
  }
  const code = text(e, 'ID')?.trim()
  const percent = text(e, 'Percent')?.trim()
  const scheme = text(e, 'TaxScheme', 'ID')?.trim()
  if (scheme !== undefined && scheme !== 'VAT') {
    throw new Unread(`${where} is in the tax scheme ${scheme}, and cella reads VAT`)
  }
  if (code !== undefined && !['S', 'Z', 'O'].includes(code)) {
    throw new Unread(`${where} is in VAT category ${code}, and cella reads S, Z and O`)
  }
  if (code !== undefined && percent !== undefined && category(percent) !== code) {
    throw new Unread(`${where} is in VAT category ${code} at ${percent}%, which is ${category(percent)}`)
  }
}

const addressed = (e: Element | undefined): Address | undefined => {
  const a = at(e, 'PostalAddress')
  if (!a) {
    return undefined
  }
  const parts: Address = {
    street: text(a, 'StreetName'),
    street_extra: text(a, 'AdditionalStreetName'),
    locality: text(a, 'CityName'),
    code: text(a, 'PostalZone'),
    country: text(a, 'Country', 'IdentificationCode'),
  }
  return Object.fromEntries(Object.entries(parts).filter(([, v]) => v !== undefined && v !== '')) as Address
}

const partyOf = (e: Element | undefined, role: string): Party => {
  const p = at(e, 'Party')
  if (!p) {
    throw new Unread(`it has no ${role}`)
  }
  const name = text(p, 'PartyLegalEntity', 'RegistrationName') ?? text(p, 'PartyName', 'Name')
  if (!name) {
    throw new Unread(`its ${role} has no name`)
  }
  const trading = text(p, 'PartyName', 'Name')?.trim()
  if (trading && trading !== name.trim()) {
    throw new Unread(`its ${role} is named ${trading} apart from its legal name, ${name}, and cella reads one name`)
  }
  const endpoint = at(p, 'EndpointID')
  const scheme = text(p, 'PartyTaxScheme', 'TaxScheme', 'ID')?.trim()
  if (scheme !== undefined && scheme !== 'VAT') {
    throw new Unread(`its ${role}'s tax number is in the tax scheme ${scheme}, and cella reads VAT`)
  }
  const vat = text(p, 'PartyTaxScheme', 'CompanyID')?.replace(/\s/g, '')
  const legal = at(p, 'PartyLegalEntity', 'CompanyID')
  if (legal?.text.trim() && legal.attrs.schemeID !== '0002') {
    throw new Unread(`its ${role}'s legal registration is in scheme ${legal.attrs.schemeID ?? 'none'}, and cella reads France's SIREN, 0002`)
  }
  const address = addressed(p)
  return {
    name,
    ...(vat ? { tax_id: /^[A-Z]{2}/.test(vat) ? { country: vat.slice(0, 2), code: vat.slice(2) } : { country: address?.country ?? '', code: vat } } : {}),
    ...(legal?.text && legal.attrs.schemeID === '0002' ? { identities: [{ type: 'SIREN', code: legal.text }] } : {}),
    ...(address ? { addresses: [address] } : {}),
    ...(endpoint?.text ? { inboxes: [{ key: 'peppol', ...(endpoint.attrs.schemeID ? { scheme: endpoint.attrs.schemeID } : {}), code: endpoint.text }] } : {}),
  }
}

// A UBL invoice's text as a GOBL invoice, its decimals as UBL wrote them;
// refused with why where it is no UBL invoice, is in a currency its
// amounts are not, or holds what GOBL's parts here cannot.
export function fromUbl(xml: string): Invoice {
  let root: Element
  try {
    root = read(xml)
  } catch (e) {
    throw new Unread((e as Error).message)
  }
  if (root.name !== 'Invoice' || root.namespace !== invoiceNamespace) {
    throw new Unread(root.name === 'Invoice' ? `its root is in the namespace ${root.namespace ?? 'none'}, and only a UBL 2.1 Invoice, ${invoiceNamespace}, is read` : `it is a ${root.name}, and only a UBL Invoice is read`)
  }
  judge(root, invoiceShape, '')
  const version = text(root, 'UBLVersionID')?.trim()
  if (version !== undefined && version !== '2.1') {
    throw new Unread(`it is UBL ${version}, and only UBL 2.1 is read`)
  }
  const type = text(root, 'InvoiceTypeCode') ?? '380'
  if (type !== '380') {
    throw new Unread(`its type is ${type}, and only a commercial invoice, 380, is read`)
  }
  const currency = need(root, 'DocumentCurrencyCode')
  const money = (e: Element | undefined, what: string): string => {
    if (!e || e.text.trim() === '') {
      throw new Unread(`it has no ${what}`)
    }
    if (e.attrs.currencyID && e.attrs.currencyID !== currency) {
      throw new Unread(`its ${what} is in ${e.attrs.currencyID}, not ${currency}`)
    }
    return e.text.trim()
  }
  const id = need(root, 'ID')
  const split = /^(.*)-([^-]+)$/.exec(id)
  const totals = at(root, 'LegalMonetaryTotal')
  const taxes = all(root, 'TaxTotal').flatMap((t) => all(t, 'TaxSubtotal'))
  taxes.forEach((t, n) => judgeCategory(at(t, 'TaxCategory'), `its tax ${n + 1}`))
  const codes = new Set([
    ...taxes.map((t) => text(t, 'TaxCategory', 'ID')?.trim()),
    ...all(root, 'InvoiceLine').map((l) => text(l, 'Item', 'ClassifiedTaxCategory', 'ID')?.trim()),
  ].filter((c) => c !== undefined))
  if (codes.has('O') && codes.size > 1) {
    throw new Unread('it is subject to VAT in part and not in part (category O), and cella reads one or the other')
  }
  // Subject to VAT where its taxes or its lines name a category but O, so
  // a line's rate is never read as none.
  const subject = [...codes].some((c) => c !== 'O')
  const vatTotal = at(all(root, 'TaxTotal').find((t) => at(t, 'TaxAmount')), 'TaxAmount')
  const lines = all(root, 'InvoiceLine').map((l, n): Line => {
    const at_ = `line ${n + 1}`
    const numbered = text(l, 'ID')?.trim()
    if (numbered && numbered !== String(n + 1)) {
      throw new Unread(`its ${at_} is numbered ${numbered}, and GOBL numbers its lines from 1 in their order`)
    }
    const item = at(l, 'Item')
    const vat = at(item, 'ClassifiedTaxCategory')
    judgeCategory(vat, `its ${at_}`)
    const percent = text(vat, 'Percent')
    const unit = at(l, 'InvoicedQuantity')?.attrs.unitCode
    if (unit !== undefined && unit !== 'C62') {
      throw new Unread(`its ${at_} counts in the unit ${unit}, and cella counts in units, C62`)
    }
    const base = text(l, 'Price', 'BaseQuantity')
    if (base !== undefined && plain(base) !== '1') {
      throw new Unread(`its ${at_} prices ${base} units at a time, and cella prices one`)
    }
    const name = text(item, 'Name')?.trim()
    if (name && text(item, 'Description')?.trim()) {
      throw new Unread(`its ${at_}'s item has both a name and a description, and cella reads one`)
    }
    return {
      i: n + 1,
      quantity: need(l, 'InvoicedQuantity'),
      item: { name: text(item, 'Name') ?? need(item, 'Description'), price: money(at(l, 'Price', 'PriceAmount'), `${at_}'s price`) },
      sum: money(at(l, 'LineExtensionAmount'), `${at_}'s amount`),
      ...(subject ? { taxes: [{ cat: 'VAT', percent: `${percent ?? '0'}%` }] } : {}),
      total: money(at(l, 'LineExtensionAmount'), `${at_}'s amount`),
    }
  })
  if (!lines.length) {
    throw new Unread('it has no line')
  }
  if (totals && ['AllowanceTotalAmount', 'ChargeTotalAmount', 'PrepaidAmount', 'PayableRoundingAmount'].some((n) => at(totals, n) && plain(at(totals, n)?.text ?? '0') !== '0')) {
    throw new Unread('it carries an allowance, a charge, a prepaid amount or a rounding, which cella does not read')
  }
  const sum = money(at(totals, 'LineExtensionAmount'), 'sum of its lines')
  if (!subject) {
    // GOBL keeps no part for what is not subject to VAT, so its one
    // subtotal is judged here, never set aside: all its lines, at no tax.
    if (taxes.length > 1) {
      throw new Unread('it is not subject to VAT and lists more than one tax, and cella reads one')
    }
    for (const t of taxes) {
      const base = money(at(t, 'TaxableAmount'), 'taxable amount')
      if (plain(base) !== plain(sum)) {
        throw new Unread(`its taxable amount, ${base}, is not the sum of its lines, ${sum}`)
      }
      const owed = money(at(t, 'TaxAmount'), 'tax at a rate')
      if (plain(owed) !== '0') {
        throw new Unread(`it is not subject to VAT, and its tax is ${owed}`)
      }
    }
    const stated = vatTotal ? money(vatTotal, 'VAT') : '0'
    if (plain(stated) !== '0') {
      throw new Unread(`it is not subject to VAT, and its VAT is ${stated}`)
    }
  }
  const dated = text(root, 'DueDate')?.trim()
  const termed = text(root, 'PaymentTerms', 'PaymentDueDate')?.trim()
  if (dated && termed && dated !== termed) {
    throw new Unread(`it is due ${dated} and its terms say ${termed}, and cella reads one due date`)
  }
  const due = dated || termed
  const general = text(root, 'Note')
  return {
    $schema: schema,
    type: 'standard',
    ...(split ? { series: split[1], code: split[2] } : { code: id }),
    issue_date: need(root, 'IssueDate'),
    currency,
    supplier: partyOf(at(root, 'AccountingSupplierParty'), 'seller'),
    customer: partyOf(at(root, 'AccountingCustomerParty'), 'buyer'),
    lines,
    ...(due ? { payment: { terms: { due_dates: [{ date: due, amount: money(at(totals, 'PayableAmount'), 'payable amount'), percent: '100%' }] } } } : {}),
    totals: {
      sum,
      total: money(at(totals, 'TaxExclusiveAmount'), 'total without VAT'),
      ...(subject
        ? {
            taxes: {
              categories: [
                {
                  code: 'VAT',
                  rates: taxes.map((t) => ({
                    base: money(at(t, 'TaxableAmount'), 'taxable amount'),
                    percent: `${text(t, 'TaxCategory', 'Percent') ?? '0'}%`,
                    amount: money(at(t, 'TaxAmount'), 'tax at a rate'),
                  })),
                  amount: money(vatTotal, 'VAT'),
                },
              ],
              sum: money(vatTotal, 'VAT'),
            },
            tax: money(vatTotal, 'VAT'),
          }
        : {}),
      total_with_tax: money(at(totals, 'TaxInclusiveAmount'), 'total with VAT'),
      payable: money(at(totals, 'PayableAmount'), 'payable amount'),
    },
    ...(general ? { notes: [{ key: 'general', text: general }] } : {}),
  }
}
