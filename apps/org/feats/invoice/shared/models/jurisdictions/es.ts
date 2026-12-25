// Spain's: the seller's name, its NIF and its seat on every invoice (Real
// Decreto 1619/2012, art. 6.1 c), d) and e)). A Spanish VAT number is ES
// and the NIF, so the particulars' VAT number carries it. Each line names
// its VAT rate.
import type { Levels } from '@cella/org-models'
import type { InvoiceJurisdiction } from '../jurisdiction.ts'

export default {
  ES: {
    mentions: ['name', 'seat', 'vat'],
    taxed: [],
    numbers: { vat: 'EU VAT number' },
    rates: null,
  },
} satisfies Levels<'ES', InvoiceJurisdiction>
