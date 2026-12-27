// GOBL, the Go Business Language, as cella reads and writes it: the
// shape of a GOBL invoice, `bill/invoice` in its draft-0 schema, and its
// amounts, percentages and quantities as the decimal strings GOBL writes,
// read into minor units by string and never through a float. A feat's
// codec maps its own document to and from it; this library knows no feat.

import { decimal, exponent, type Rounding } from '@cella/org-db'

import type { Address } from './invoice.ts'

export * from './invoice.ts'
export * from './ubl.ts'

// A decimal as GOBL writes it, `1440000` in EUR's cents as `14400.00`:
// the currency's own count of decimals, a minus sign where it is below
// nothing.
export function amount(minor: number, currency: string): string {
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`${minor} is no whole number of minor units`)
  }
  const places = exponent(currency)
  const digits = String(Math.abs(minor)).padStart(places + 1, '0')
  const sign = minor < 0 ? '-' : ''
  return places ? `${sign}${digits.slice(0, -places)}.${digits.slice(-places)}` : `${sign}${digits}`
}

// An amount GOBL wrote, in the currency's minor units: refused past the
// currency's decimals, never rounded.
export function minor(written: string, currency: string): number {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(written.trim())
  if (!m) {
    throw new Error(`“${written}” is not an amount written with digits and one decimal point`)
  }
  const places = exponent(currency)
  const frac = (m[3] ?? '').replace(/0+$/, '')
  if (frac.length > places) {
    throw new Error(`“${written}” has more decimals than ${currency}'s ${places}`)
  }
  return decimal(`${m[2]}${frac ? `.${frac}` : ''}`, places) * (m[1] ? -1 : 1)
}

// A decimal written by its digits alone: no trailing zero after the
// point and no point with nothing after it, `2.50` as `2.5` and `1.000`
// as `1`; refused for anything but a decimal.
export function plain(written: string): string {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(written.trim())
  if (!m) {
    throw new Error(`“${written}” is not a decimal`)
  }
  const whole = m[2].replace(/^0+(?=\d)/, '')
  const frac = (m[3] ?? '').replace(/0+$/, '')
  return `${m[1]}${whole}${frac ? `.${frac}` : ''}`
}

// A percentage as GOBL writes it, `20%` or `5.5%`, from a decimal string
// of percent.
export const percent = (rate: string): string => `${plain(rate)}%`

// A percentage GOBL wrote, `20.0%`, as a plain decimal of percent, `20`.
export function rate(written: string): string {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*%\s*$/.exec(written)
  if (!m) {
    throw new Error(`“${written}” is not a percentage`)
  }
  return plain(m[1])
}

// A decimal string as a whole number and the power of ten it is scaled
// by, exactly: `2.5` is 25 and 1.
function scaled(written: string): { n: bigint; k: number } {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(written.trim())
  if (!m) {
    throw new Error(`“${written}” is not a decimal`)
  }
  const frac = m[3] ?? ''
  return { n: BigInt(m[2] + frac) * (m[1] ? -1n : 1n), k: frac.length }
}

// `n / d` as a whole number by `mode`, as the notary's `cella.round`
// rounds a numeric.
function rounded(n: bigint, d: bigint, mode: Rounding): bigint {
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
  return away ? q + (n < 0n ? -1n : 1n) : q
}

const safe = (b: bigint): number => {
  if (b > BigInt(Number.MAX_SAFE_INTEGER) || b < -BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('the amount is more than a number holds exactly')
  }
  return Number(b)
}

// Minor units times a decimal quantity, rounded by `mode`, as the
// notary's `cella.line_amount` makes a line's amount; `exact` says
// whether it needed no rounding.
export function times(minor: number, quantity: string, mode: Rounding): { amount: number; exact: boolean } {
  const q = scaled(quantity)
  const n = BigInt(minor) * q.n
  const d = 10n ** BigInt(q.k)
  return { amount: safe(rounded(n, d, mode)), exact: n % d === 0n }
}

// The tax on minor units at a rate in percent, rounded by `mode`, as the
// notary's `cella.line_vat` makes a line's VAT.
export function tax(minor: number, rate: string, mode: Rounding): number {
  const r = scaled(rate)
  return safe(rounded(BigInt(minor) * r.n, 100n * 10n ** BigInt(r.k), mode))
}

// An address kept as its lines, one per line, as GOBL's parts: its first
// line the street, the lines between the street's extra, and its last,
// where it starts with a postal code, a word holding a digit, the code
// and the locality; `country` the one the lines do not name. Read back by
// `lines`, the same lines.
export function address(text: string, country: string): Address {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const last = lines.length > 1 ? /^(\S*\d\S*)\s+(.+)$/.exec(lines[lines.length - 1]) : null
  const street = last ? lines.slice(0, -1) : lines
  return {
    ...(street[0] ? { street: street[0] } : {}),
    ...(street.length > 1 ? { street_extra: street.slice(1).join('\n') } : {}),
    ...(last ? { code: last[1], locality: last[2] } : {}),
    country,
  }
}

// An address's lines, as `address` read them.
export function lines(a: Address): string {
  const place = [a.code, a.locality].filter(Boolean).join(' ')
  return [a.street, a.street_extra, place].filter(Boolean).join('\n')
}
