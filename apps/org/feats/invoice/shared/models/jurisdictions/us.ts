// The United States': no federal law sets an invoice's mentions, so it
// carries the seller's legal name and seat, the practice; it levies no
// VAT, so no VAT number. A sale owes its destination's sales tax, its
// state's and its localities', which no table here holds: California's
// tax agency gives each address's rate, read by its driver, `cdtfa`. A
// state no driver serves yet names none, and each line its own rate.
import type { Levels } from '@cella/org-models'
import type { InvoiceJurisdiction } from '../jurisdiction.ts'

export default {
  US: {
    mentions: ['name', 'seat'],
    taxed: [],
    rates: null,
  },
  'US-CA': {
    rates: 'cdtfa',
  },
} satisfies Levels<'US', InvoiceJurisdiction>
