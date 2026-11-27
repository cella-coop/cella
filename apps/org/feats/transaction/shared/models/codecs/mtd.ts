// A VAT return to and from HMRC's Making Tax Digital VAT API, version 1.0
// (index.md, "VAT return"): a pure mapping, no I/O, which the driver in
// `server/drivers/mtd/` sends. Boxes 1 to 5 go in pounds and pence and 6
// to 9 in whole pounds, their pence dropped toward nothing, as HMRC asks;
// every amount is written from its minor units as text, never through a
// float.
import type { Filed, Obligation, VatReturn } from '../vat-return.ts'

// HMRC files in pounds sterling, two minor digits.
const PENCE = 100n

const amount = (minor: number, box: string): bigint => {
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`box ${box} holds ${minor}, no whole number of pence`)
  }
  return BigInt(minor)
}

// Pounds and pence, `-12.05` from -1205.
export const pounds = (minor: number, box = '?'): string => {
  const n = amount(minor, box)
  const abs = n < 0n ? -n : n
  return `${n < 0n ? '-' : ''}${abs / PENCE}.${(abs % PENCE).toString().padStart(2, '0')}`
}

// Whole pounds, the pence dropped toward nothing, `-12` from -1299.
export const whole = (minor: number, box = '?'): string => {
  return `${amount(minor, box) / PENCE}`
}

// The return as HMRC's body for the period under `periodKey`, finalised:
// the JSON text a submission posts. A return in any currency but GBP is
// refused, since HMRC takes pounds only.
export function body(periodKey: string, r: VatReturn): string {
  if (r.currency !== 'GBP') {
    throw new Error(`a VAT return in ${r.currency} is refused: HMRC takes a return in GBP, the base of a UK coop's books`)
  }
  if (!/^[A-Z0-9#]{4}$/.test(periodKey)) {
    throw new Error(`“${periodKey}” is no period key HMRC gives: it is four characters, as an obligation names it`)
  }
  if (r.netVatDue < 0) {
    throw new Error(`box 5 holds ${pounds(r.netVatDue, '5')}: it is the difference of boxes 3 and 4, never below nothing`)
  }
  const fields: [string, string][] = [
    ['vatDueSales', pounds(r.vatDueSales, '1')],
    ['vatDueAcquisitions', pounds(r.vatDueAcquisitions, '2')],
    ['totalVatDue', pounds(r.totalVatDue, '3')],
    ['vatReclaimedCurrPeriod', pounds(r.vatReclaimed, '4')],
    ['netVatDue', pounds(r.netVatDue, '5')],
    ['totalValueSalesExVAT', whole(r.totalSales, '6')],
    ['totalValuePurchasesExVAT', whole(r.totalPurchases, '7')],
    ['totalValueGoodsSuppliedExVAT', whole(r.totalSupplied, '8')],
    ['totalAcquisitionsExVAT', whole(r.totalAcquisitions, '9')],
  ]
  return `{"periodKey":${JSON.stringify(periodKey)},${fields.map(([k, v]) => `"${k}":${v}`).join(',')},"finalised":true}`
}

const text = (o: Record<string, unknown>, key: string, what: string): string => {
  const v = o[key]
  if (typeof v !== 'string') {
    throw new Error(`HMRC's ${what} holds no ${key}`)
  }
  return v
}

const optional = (o: Record<string, unknown>, key: string): string | undefined => (typeof o[key] === 'string' ? (o[key] as string) : undefined)

// HMRC's obligations, read from the JSON it answers.
export function obligations(json: unknown): Obligation[] {
  const list = (json as { obligations?: unknown })?.obligations
  if (!Array.isArray(list)) {
    throw new Error('HMRC answered no list of obligations')
  }
  return list.map((o: Record<string, unknown>) => {
    const status = text(o, 'status', 'obligation')
    if (status !== 'O' && status !== 'F') {
      throw new Error(`HMRC's obligation holds a status ${status}, neither open nor fulfilled`)
    }
    const received = optional(o, 'received')
    return {
      periodKey: text(o, 'periodKey', 'obligation'),
      start: text(o, 'start', 'obligation'),
      end: text(o, 'end', 'obligation'),
      due: text(o, 'due', 'obligation'),
      status,
      ...(received === undefined ? {} : { received }),
    }
  })
}

// HMRC's receipt for a return, read from the JSON it answers.
export function filed(json: unknown): Filed {
  const o = (json ?? {}) as Record<string, unknown>
  const paymentIndicator = optional(o, 'paymentIndicator')
  const chargeRefNumber = optional(o, 'chargeRefNumber')
  return {
    processingDate: text(o, 'processingDate', 'receipt'),
    formBundleNumber: text(o, 'formBundleNumber', 'receipt'),
    ...(paymentIndicator === undefined ? {} : { paymentIndicator }),
    ...(chargeRefNumber === undefined ? {} : { chargeRefNumber }),
  }
}
