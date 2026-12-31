// France's: the seller's legal name, form, seat, SIREN and trade register
// on every invoice, and its VAT number where a line carries VAT (code de
// commerce L441-9 and R123-237; CGI, annexe II, art. 242 nonies A, I, 2°).
// Each line names its VAT rate.
import type { Levels } from '@cella/org-models'
import type { InvoiceJurisdiction } from '../jurisdiction.ts'

export default {
  FR: {
    mentions: ['name', 'form', 'seat', 'siren', 'rcs'],
    taxed: ['vat'],
    numbers: { vat: 'EU VAT number' },
    rates: null,
  },
} satisfies Levels<'FR', InvoiceJurisdiction>
