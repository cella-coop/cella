// Canada's: no law sets an invoice's mentions beyond the tax's, so it
// carries the seller's legal name and seat, the practice, and, where a
// line carries tax, its GST/HST registration number, which a customer
// needs to claim the tax back by an input tax credit (Input Tax Credit
// Information (GST/HST) Regulations, s. 3). In Quebec, a line carrying
// the QST stacked on the GST carries the seller's QST registration number
// beside it, which a customer needs to claim the QST back by an input tax
// refund (Act respecting the Québec sales tax, s. 201, and its
// regulation's s. 201R1). Each line names its VAT's rate, its standard
// rate where it is left empty, as the VAT library holds it; no service
// gives it, since the acts set it.
import type { Levels } from '@cella/org-models'
import type { InvoiceJurisdiction } from '../jurisdiction.ts'

export default {
  CA: {
    mentions: ['name', 'seat'],
    taxed: ['vat'],
    numbers: { vat: 'GST/HST registration number' },
    rates: null,
  },
  'CA-QC': {
    levied: { qst: ['qst'] },
    numbers: { qst: 'QST registration number' },
  },
} satisfies Levels<'CA', InvoiceJurisdiction>
