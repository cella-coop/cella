// The invoice to and from UBL, as EN 16931 and Peppol BIS Billing 3.0 lay
// it out, through GOBL: the invoice to GOBL by its own codec, and GOBL to
// UBL by the GOBL library. Pure, with no I/O.

import type { Rounding } from '@cella/org-db'
import { fromUbl as readUbl, toUbl as writeUbl, Unread } from '@cella/org-gobl'
import { coded, fromGobl, toGobl, Unmapped, vatOnly, type Codes, type Endpoints, type Standard } from './gobl.ts'

// An invoice as a UBL invoice's text: `country` is the coop's, which an
// address that names none is in; `at`, each party's Peppol endpoint,
// where it travels over Peppol. EN 16931 carries one tax a line, the
// VAT, so a GST or an HST travels as the line's VAT, and an invoice a line
// of which bears a levy stacked on it, Quebec's QST, is refused with why
// (`Unmapped`), its levy named as `codes`, the build's, name it.
export function toUbl(s: Standard, country: string, at?: Endpoints, codes: Codes = coded()): string {
  const n = s.lines.findIndex((l) => l.stacked?.length)
  if (n >= 0) {
    const levy = s.lines[n].stacked![0].levy
    throw new Unmapped(`line ${n + 1} bears the ${codes.stacked[levy]?.name ?? levy} beside its VAT, and UBL, as EN 16931 lays it out, carries one tax a line`)
  }
  return writeUbl(toGobl(s, country, at, vatOnly))
}

// A UBL invoice's text as the invoice it carries, exactly or not at all,
// as `fromGobl` reads it, `country` the coop's, each line's one tax its
// VAT; refused with why (`Unmapped`).
export function fromUbl(xml: string, mode: Rounding, country: string): Standard {
  try {
    return fromGobl(readUbl(xml), mode, country, vatOnly)
  } catch (e) {
    throw e instanceof Unread ? new Unmapped(e.message) : e
  }
}
