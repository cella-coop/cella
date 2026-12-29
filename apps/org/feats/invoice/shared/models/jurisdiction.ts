// Invoice's jurisdiction data (architecture/locales.md, "Jurisdictions in the
// feats"): which of the seller's particulars an invoice must carry, and
// where a sale's tax rate comes from. `invoice.identified` reads the
// mentions, and an issue the rate service, from the data the build wrote.

// The seller's particulars, each by the key `invoice.seller()` keeps it
// under: its legal name, legal form, seat, SIREN, trade register and VAT
// number.
export const particulars = ['name', 'form', 'seat', 'siren', 'rcs', 'vat'] as const

export type Mention = (typeof particulars)[number]

// A jurisdiction's data: the particulars every invoice carries, those it
// carries where a line carries tax, and the rate service giving a sale's
// tax at its destination, by its driver's name, null where each line
// names its own rate.
export type InvoiceJurisdiction = {
  mentions: Mention[]
  taxed: Mention[]
  rates: string | null
}
