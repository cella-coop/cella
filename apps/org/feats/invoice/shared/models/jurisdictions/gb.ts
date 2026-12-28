// The UK's: the seller's name and address on every invoice, and its VAT
// registration number where a line carries VAT, a VAT invoice's
// particulars (The Value Added Tax Regulations 1995, reg. 14(1)). Each
// line names its VAT rate.
import type { Levels } from '@cella/org-models'
import type { InvoiceJurisdiction } from '../jurisdiction.ts'

export default {
  GB: {
    mentions: ['name', 'seat'],
    taxed: ['vat'],
    rates: null,
  },
} satisfies Levels<'GB', InvoiceJurisdiction>
