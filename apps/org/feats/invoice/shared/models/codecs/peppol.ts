// The invoice on Peppol, a pure mapping with no I/O: a participant's
// identifier read and written, the profile an invoice travels under, and
// the message an access point delivers, the invoice in UBL with both
// parties' endpoints. An access point is a driver, behind the send's
// `AccessPoint` port; nothing here sends.

import { customization, profile } from '@cella/org-gobl'
import type { Delivering } from '../invoice.ts'
import type { Participant, Standard } from './gobl.ts'
import { toUbl } from './ubl.ts'

// Why an invoice cannot travel over Peppol as asked.
export class Unsendable extends Error {}

// A participant's identifier as Peppol writes it, the scheme and the id
// after a colon, `0192:987654321`, read; refused with why where it is no
// such identifier, and a Norwegian organisation number, scheme 0192,
// where it is not nine digits.
export function participant(text: string): Participant {
  const m = /^(\d{4}):(\S+)$/.exec(text.trim())
  if (!m) {
    throw new Unsendable(`${text} is no Peppol participant, which is a four-digit scheme, a colon and an id, as 0192:987654321`)
  }
  const [, scheme, id] = m
  if (scheme === '0192' && !/^\d{9}$/.test(id)) {
    throw new Unsendable(`${text} names no Norwegian organisation number, which is nine digits`)
  }
  return { scheme, id }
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
// organisation number and MVA, refused with why where it is not.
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
    payload: toUbl(s, country, { seller: from, buyer: to }),
  }
}
