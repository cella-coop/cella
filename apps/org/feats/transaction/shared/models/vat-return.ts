// A VAT return as the journal gives it for a period (index.md, "VAT
// return"): its nine boxes in the base's minor units, each a whole number
// read through core db's `whole`, and the base they are counted in.
export type VatReturn = {
  // The base currency, the journal's.
  currency: string
  // Box 1: the VAT charged on sales.
  vatDueSales: number
  // Box 2: the VAT due on goods brought into Northern Ireland from the EU.
  vatDueAcquisitions: number
  // Box 3: boxes 1 and 2.
  totalVatDue: number
  // Box 4: the VAT reclaimed on purchases.
  vatReclaimed: number
  // Box 5: the difference of boxes 3 and 4, never below nothing.
  netVatDue: number
  // Box 6: sales and other outputs, VAT left out.
  totalSales: number
  // Box 7: purchases and other inputs, VAT left out.
  totalPurchases: number
  // Box 8: goods supplied from Northern Ireland to the EU, VAT left out.
  totalSupplied: number
  // Box 9: goods acquired into Northern Ireland from the EU, VAT left out.
  totalAcquisitions: number
}

// An obligation HMRC holds of a VAT registration: the period a return is
// due for, under the key a submission names, its dates as ISO days.
export type Obligation = {
  periodKey: string
  start: string
  end: string
  due: string
  // `O` open, `F` fulfilled, as HMRC says them.
  status: 'O' | 'F'
  received?: string
}

// HMRC's receipt for a return it took.
export type Filed = {
  processingDate: string
  formBundleNumber: string
  paymentIndicator?: string
  chargeRefNumber?: string
}
