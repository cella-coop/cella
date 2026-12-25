// Invoice's jurisdiction data (architecture/locales.md, "Jurisdictions in the
// feats"): which of the seller's particulars an invoice must carry, the
// name each registration number prints under, and where a sale's tax rate
// comes from. `invoice.identified` reads the mentions, the PDF the names,
// and an issue the rate service, from the data the build wrote.

// The seller's particulars, each by the key `invoice.seller()` keeps it
// under: its legal name, legal form, seat, SIREN, trade register, VAT
// number and QST registration number.
export const particulars = ['name', 'form', 'seat', 'siren', 'rcs', 'vat', 'qst'] as const

export type Mention = (typeof particulars)[number]

// A jurisdiction's data: the particulars every invoice carries, those it
// carries where a line carries tax, and those it carries where a line
// carries a levy stacked on its VAT, by the levy's key (the VAT library's
// `Levy`); the name the PDF prints each registration number under, by its
// particular's key, `VAT number` for the VAT's where it names none; and
// the rate service giving a sale's tax at its destination, by its
// driver's name, null where each line names its own rate.
export type InvoiceJurisdiction = {
  mentions: Mention[]
  taxed: Mention[]
  levied?: Record<string, Mention[]>
  numbers?: Partial<Record<Mention, string>>
  rates: string | null
}
