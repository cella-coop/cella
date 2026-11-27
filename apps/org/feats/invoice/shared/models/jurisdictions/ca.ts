// Canada's: no law sets an invoice's mentions beyond the tax's, so it
// carries the seller's legal name and seat, the practice, and, where a
// line carries tax, its GST/HST registration number, which a customer
// needs to claim the tax back (Input Tax Credit Information (GST/HST)
// Regulations, s. 3). Each line names its rate, the province's sum
// where it is left empty, as the VAT library holds it; no service gives
// it, since the acts set it.
import type { Levels } from '@cella/org-models'
import type { InvoiceJurisdiction } from '../jurisdiction.ts'

export default {
  CA: {
    mentions: ['name', 'seat'],
    taxed: ['vat'],
    rates: null,
  },
} satisfies Levels<'CA', InvoiceJurisdiction>
