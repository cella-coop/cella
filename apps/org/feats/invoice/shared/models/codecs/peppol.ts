// The invoice on Peppol, a pure mapping with no I/O: a participant's
// identifier read and written, the profile an invoice travels under, and
// the message an access point delivers, the invoice in UBL with both
// parties' endpoints. An access point is a driver, behind the send's
// `AccessPoint` port; nothing here sends.

import { customization, profile } from '@cella/org-gobl'
import type { Delivering } from '../invoice.ts'
import { Unmapped, type Endpoints, type Participant, type Standard } from './gobl.ts'
import { toUbl } from './ubl.ts'

// Why an invoice cannot travel over Peppol as asked, and, where it is no
// correction of the invoice, what would fix it.
export class Unsendable extends Error {
  readonly fix?: string

  constructor(message: string, fix?: string) {
    super(message)
    this.fix = fix
  }
}

// A participant's identifier as Peppol writes it, the scheme and the id
// after a colon, `0192:987654321`, read; refused with why where it is no
// such identifier, a Norwegian organisation number, scheme 0192, where it
// is not nine digits, a UK VAT number, scheme 9932, where it is not GB and
// nine or twelve digits, or a government department's GD or a health
// authority's HA and three, and a Global Location Number, scheme 0088, by
// which the NHS's trusts receive, where it is not thirteen digits ending
// in its GS1 check digit.
export function participant(text: string): Participant {
  const m = /^(\d{4}):(\S+)$/.exec(text.trim())
  if (!m) {
    throw new Unsendable(`${text} is no Peppol participant, which is a four-digit scheme, a colon and an id, as 0192:987654321`)
  }
  const [, scheme, id] = m
  if (scheme === '0192' && !/^\d{9}$/.test(id)) {
    throw new Unsendable(`${text} names no Norwegian organisation number, which is nine digits`)
  }
  if (scheme === '9932' && !/^GB(\d{9}|\d{12}|GD[0-4]\d{2}|HA[5-9]\d{2})$/.test(id)) {
    throw new Unsendable(`${text} names no UK VAT number, which is GB and nine or twelve digits, as GB123456789`)
  }
  if (scheme === '0088' && !gln(id)) {
    throw new Unsendable(`${text} names no Global Location Number, which is thirteen digits, the last its GS1 check digit`)
  }
  return { scheme, id }
}

// Whether an id is a Global Location Number: thirteen digits, the last the
// GS1 check digit of the twelve before it, weighted 3 and 1 from the right.
const gln = (id: string): boolean => {
  if (!/^\d{13}$/.test(id)) return false
  const digits = [...id].map(Number)
  const sum = digits.slice(0, 12).reverse().reduce((n, d, i) => n + d * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === digits[12]
}

// A participant's identifier as Peppol writes it.
export const written = (p: Participant): string => `${p.scheme}:${p.id}`

// The document type an invoice travels as, Peppol BIS Billing 3.0's UBL
// invoice, and the process it belongs to, billing; Norway's EHF Billing
// 3.0 is BIS Billing 3.0 and travels as the same.
export const peppolDocument = `urn:oasis:names:specification:ubl:schema:xsd:Invoice-2::Invoice##${customization}::2.1`
export const peppolProcess = profile

// The profile an invoice travels under: `ehf`, Norway's EHF Billing 3.0,
// for a Norwegian seller's, by its VAT number's country or the coop's
// where it carries none; `bis`, Peppol BIS Billing 3.0, for any other.
export type Profile = Delivering['profile']

export const profiled = (s: Standard, country: string): Profile =>
  ((s.seller.vat ? /^[A-Z]{2}/.exec(s.seller.vat.replace(/\s/g, ''))?.[0] : null) ?? country) === 'NO' ? 'ehf' : 'bis'

// A message as an access point delivers it: its key, the same for one
// invoice to one receiver however often it is sent, so an access point
// delivers it once; who sends and who receives; its profile, document type
// and process; and its payload, the invoice in UBL.
export interface Message {
  key: string
  from: Participant
  to: Participant
  profile: Profile
  document: string
  process: string
  payload: string
}

// An issued invoice as the message delivering it from `from`, the coop, to
// `to`, each named as the party's endpoint in its UBL; `country` is the
// coop's. A Norwegian seller's is judged by Norway's rules first
// (NO-R-001): its VAT number, where it carries one, is NO, its nine-digit
// organisation number and MVA, refused with why where it is not. An
// invoice its UBL cannot carry, a line bearing a levy stacked on its VAT
// as Quebec's QST, is refused too: it travels as GOBL, never over Peppol.
export function message(s: Standard, from: Participant, to: Participant, country: string): Message {
  const p = profiled(s, country)
  const vat = s.seller.vat?.replace(/\s/g, '')
  if (p === 'ehf' && vat && !/^NO\d{9}MVA$/.test(vat)) {
    throw new Unsendable(`the seller's VAT number ${vat} is not NO, nine digits and MVA, as Norway's rules ask of a Norwegian seller's invoice`)
  }
  return {
    key: `${s.id} to ${written(to)}`,
    from,
    to,
    profile: p,
    document: peppolDocument,
    process: peppolProcess,
    payload: carried(s, country, { seller: from, buyer: to }),
  }
}

// The invoice in UBL as a message carries it, refused where UBL cannot
// carry it, saying how it is delivered instead.
function carried(s: Standard, country: string, at: Endpoints): string {
  try {
    return toUbl(s, country, at)
  } catch (e) {
    throw e instanceof Unmapped ? new Unsendable(e.message, 'Send it without a Peppol address, and deliver its GOBL another way.') : e
  }
}
