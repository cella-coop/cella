// Typed money, read by string into minor units, never through a float: the
// one parser every form and importer reads an amount or a percentage by.
// It refuses more decimals than the currency has, and never rounds, as
// the notary's `cella.parse` refuses them (core/notary's index.md).

import { base, country, rounding, subdivision } from './jurisdiction.ts'

// The coop's base currency, which a document carries unless it says
// otherwise, the mode it rounds money by, its country and its province or
// state, if it names one, generated from its jurisdiction.
export { base, country, rounding, subdivision }

// The modes money is rounded by to a whole minor unit, as the notary's
// `cella.rounding_modes()` names them.
export type Rounding = 'half-away-from-zero' | 'half-even' | 'toward-zero' | 'away-from-zero'

// `x` to a whole number by `mode`, the coop's unless it names another,
// as the notary's `cella.round` rounds a numeric.
export function round(x: number, mode: Rounding = rounding): number {
  const t = Math.trunc(x)
  const f = Math.abs(x - t)
  const away = mode === 'half-away-from-zero' ? f >= 0.5 : mode === 'half-even' ? f > 0.5 || (f === 0.5 && t % 2 !== 0) : mode === 'away-from-zero' ? f > 0 : false
  const r = away ? t + Math.sign(x) : t
  return r === 0 ? 0 : r
}

// `whole` minor units divided by the decimal `by`, a string as SQL gives
// a numeric, rounded to a whole number by `mode`, the coop's unless it
// names another: exactly as the notary's `cella.round` rounds the numeric
// quotient, never through a float.
export function divided(whole: number, by: string, mode: Rounding = rounding): number {
  if (!Number.isSafeInteger(whole)) {
    throw new Error(`${whole} is no whole number of minor units an amount may be`)
  }
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(by.trim())
  if (!m) {
    throw new Error(`${by} is not a decimal`)
  }
  const digits = m[3] ?? ''
  let d = BigInt(m[2] + digits) * (m[1] ? -1n : 1n)
  if (d === 0n) {
    throw new Error(`${whole} cannot be divided by nothing`)
  }
  let n = BigInt(whole) * 10n ** BigInt(digits.length)
  if (d < 0n) {
    n = -n
    d = -d
  }
  const q = n / d
  const r = n % d
  const twice = 2n * (r < 0n ? -r : r)
  const away =
    r === 0n ? false
    : mode === 'away-from-zero' ? true
    : mode === 'toward-zero' ? false
    : twice !== d ? twice > d
    : mode === 'half-away-from-zero' || q % 2n !== 0n
  const out = away ? q + (n < 0n ? -1n : 1n) : q
  if (out > BigInt(Number.MAX_SAFE_INTEGER) || out < -BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`${whole} divided by ${by} is more than an amount may be`)
  }
  return Number(out)
}

// Each currency and its exponent, its count of minor digits, as
// `cella.currency` holds them from ISO 4217; a slice test checks they are
// the notary's, every code and every exponent.
const exponents: Record<string, number> = Object.fromEntries([
  ...['AED', 'AFN', 'ALL', 'AMD', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM', 'BBD', 'BDT', 'BGN', 'BMD', 'BND', 'BOB',
    'BRL', 'BSD', 'BTN', 'BWP', 'BYN', 'BZD', 'CAD', 'CDF', 'CHF', 'CNY', 'COP', 'CRC', 'CUP', 'CVE', 'CZK', 'DKK',
    'DOP', 'DZD', 'EGP', 'ERN', 'ETB', 'EUR', 'FJD', 'FKP', 'GBP', 'GEL', 'GHS', 'GIP', 'GMD', 'GTQ', 'GYD', 'HKD',
    'HNL', 'HTG', 'HUF', 'IDR', 'ILS', 'INR', 'IRR', 'JMD', 'KES', 'KGS', 'KHR', 'KPW', 'KYD', 'KZT', 'LAK', 'LBP',
    'LKR', 'LRD', 'LSL', 'MAD', 'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP', 'MRU', 'MUR', 'MVR', 'MWK', 'MXN', 'MYR',
    'MZN', 'NAD', 'NGN', 'NIO', 'NOK', 'NPR', 'NZD', 'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'QAR', 'RON', 'RSD',
    'RUB', 'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD', 'SHP', 'SLE', 'SOS', 'SRD', 'SSP', 'STN', 'SVC', 'SYP', 'SZL',
    'THB', 'TJS', 'TMT', 'TOP', 'TRY', 'TTD', 'TWD', 'TZS', 'UAH', 'USD', 'UYU', 'UZS', 'VES', 'WST', 'XCD', 'XCG',
    'YER', 'ZAR', 'ZMW', 'ZWG'].map((c) => [c, 2]),
  ...['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'].map((c) => [c, 0]),
  ...['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'].map((c) => [c, 3]),
  ...['CLF', 'UYW'].map((c) => [c, 4]),
])

// Every code a currency is written by.
export const currencies: readonly string[] = Object.keys(exponents)

// A currency's exponent: 2 for EUR, 0 for ISK, 3 for KWD; refused for a
// code `cella.currency` does not hold, as `cella.exponent` refuses it.
export const exponent = (currency: string): number => {
  const e = Object.hasOwn(exponents, currency) ? exponents[currency] : undefined
  if (e === undefined) {
    throw new Error(`“${currency}” is no currency ISO 4217 names: write its three-letter code, such as EUR`)
  }
  return e
}

// A decimal typed with a point or a comma, its thousands spaced or not,
// `1 234,56` or `1234.56`, as an integer of `places` decimals: 123456 at
// two. Refused past `places` decimals, for anything but digits, or past
// what a number holds exactly (2^53); below nothing only where `signed`.
export function decimal(typed: string, places: number, signed = false): number {
  const t = typed.replace(/[\s  ]/g, '')
  const m = /^(-?)(\d+)(?:[.,](\d+))?$/.exec(t)
  if (!m || (m[1] && !signed)) {
    throw new Error(`“${typed}” is not a number written with digits and at most one decimal point`)
  }
  const frac = m[3] ?? ''
  if (frac.length > places) {
    throw new Error(`“${typed}” has ${frac.length} decimals, more than the ${places} it may have`)
  }
  const whole = BigInt(m[2]) * 10n ** BigInt(places) + BigInt(frac.padEnd(places, '0') || '0')
  if (whole > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`“${typed}” is more than an amount may be`)
  }
  return m[1] ? -Number(whole) : Number(whole)
}

// An amount typed in a currency, in its minor units: `12,50` in EUR is
// 1250, `5000` in ISK 5000; more than nothing unless `positive` is false,
// as an invoice's line may be.
export function minor(typed: string, currency: string = base, positive = true): number {
  const n = decimal(typed, exponent(currency), !positive)
  if (positive && n <= 0) {
    throw new Error(`“${typed}” is not an amount in ${currency}: it is more than nothing`)
  }
  return n
}

// A percentage typed, `20`, `5,5` or `2.1`, in whole hundredths of a
// percent, as a signed request holds it: 550 for 5,5 %. Refused below
// nothing or past two decimals.
export function hundredths(typed: string): number {
  return decimal(typed, 2)
}

// A percentage typed to the thousandth, `9,375`, `8.875` or `20`, in whole
// thousandths of a percent, as a signed request holds a VAT or sales-tax
// rate: 9375 for 9,375 %. Refused below nothing or past three decimals.
export function thousandths(typed: string): number {
  return decimal(typed, 3)
}

// Hours typed, `7,5` or `1.25`, as whole minutes: read in hundredths of
// an hour, refused below nothing or past two decimals, never through a
// float. A hundredth is 0.6 of a minute, so the nearest minute is never a
// tie: 1,01 hours is 61 minutes.
export function minutes(typed: string): number {
  return Math.round((decimal(typed, 2) * 3) / 5)
}

// A whole number of minor units as SQL gives it, never through a float: a
// `bigint` or a `numeric` sum read as text, as `pg` reads both, or a
// number already whole; refused for a fraction, for anything but digits,
// and past 2^53, where a number stops holding every integer exactly. Each
// read of money from SQL goes through it, `null` staying `null`.
export function whole(v: unknown): number
export function whole(v: unknown, nullable: true): number | null
export function whole(v: unknown, nullable = false): number | null {
  if (v === null || v === undefined) {
    if (nullable) {
      return null
    }
    throw new Error('an amount is missing')
  }
  const n = typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : /^-?\d+$/.test(String(v)) ? Number(v) : Number.NaN
  if (!Number.isSafeInteger(n)) {
    throw new Error(`${String(v)} is no whole amount a number holds exactly`)
  }
  return n
}

// A sum of whole minor units, checked: added exactly, as bigints, so no
// step of it rounds, and refused where the sum passes 2^53, where a number
// stops holding it exactly.
export function plus(...amounts: number[]): number {
  const exact = amounts.every(Number.isSafeInteger) ? amounts.reduce((s, a) => s + BigInt(a), 0n) : null
  const sum = exact === null ? Number.NaN : Number(exact)
  if (exact === null || !Number.isSafeInteger(sum) || BigInt(sum) !== exact) {
    throw new Error(`a sum of ${amounts.length} amounts is past what a number holds exactly`)
  }
  return sum
}
