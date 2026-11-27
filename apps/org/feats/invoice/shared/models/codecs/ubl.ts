// The invoice to and from UBL, as EN 16931 and Peppol BIS Billing 3.0 lay
// it out, through GOBL: the invoice to GOBL by its own codec, and GOBL to
// UBL by the GOBL library. Pure, with no I/O.

import type { Rounding } from '@cella/org-db'
import { fromUbl as readUbl, toUbl as writeUbl, Unread } from '@cella/org-gobl'
import { fromGobl, toGobl, Unmapped, type Endpoints, type Standard } from './gobl.ts'

// An invoice as a UBL invoice's text: `country` is the coop's, which an
// address that names none is in; `at`, each party's Peppol endpoint,
// where it travels over Peppol.
export const toUbl = (s: Standard, country: string, at?: Endpoints): string => writeUbl(toGobl(s, country, at))

// A UBL invoice's text as the invoice it carries, exactly or not at all,
// as `fromGobl` reads it, `country` the coop's; refused with why
// (`Unmapped`).
export function fromUbl(xml: string, mode: Rounding, country: string): Standard {
  try {
    return fromGobl(readUbl(xml), mode, country)
  } catch (e) {
    throw e instanceof Unread ? new Unmapped(e.message) : e
  }
}
