// Formats for what the shell shows. Amounts are whole minor units of their
// document's currency, shown the French way, as Lanterne writes them, or
// the North American way in a coop in the United States or Canada, and
// formatted from a decimal string, never through a float; dates are ISO
// days, shown and typed in the app's locale.

import { base, country } from './jurisdiction.ts'

// The English the build's country, as generated, writes, where it has one
// of its own: the United States' and Canada's.
const english: Record<string, string> = { US: 'en-US', CA: 'en-CA' }
const own = english[country as string]

// The app's locale, by the build's country: how its days are written,
// shown and typed alike, so a date field reads 16/10/2026 whatever the
// browser's own language, 10/16/2026 in the United States and 2026-10-16
// in Canada, whose English it writes there.
export const locale = own ?? 'en-GB'

// How an amount is written: the French way, 1 234,50 €, but in the United
// States and Canada, $1,234.50.
const written = own ?? 'fr-FR'

// The coop's base currency, which a document carries unless it says
// otherwise, generated from its jurisdiction.
export { base }

const days = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

const currencyFormat = (currency: string) => new Intl.NumberFormat(written, { style: 'currency', currency })

// A currency's minor digits, its ISO 4217 exponent: 2 for EUR, 0 for ISK.
export const places = (currency: string = base) => currencyFormat(currency).resolvedOptions().maximumFractionDigits ?? 2

// Whole minor units as the decimal string of `exponent` minor digits, by
// string alone: `-1250` at 2 is `-12.50`.
export function decimalOf(minor: unknown, exponent: number): string {
  const s = String(minor).trim()
  if (!/^-?\d+$/.test(s)) {
    return s
  }
  const neg = s.startsWith('-')
  const digits = (neg ? s.slice(1) : s).padStart(exponent + 1, '0')
  const whole = digits.slice(0, digits.length - exponent).replace(/^0+(?=\d)/, '')
  const frac = exponent ? `.${digits.slice(digits.length - exponent)}` : ''
  return `${neg ? '-' : ''}${whole}${frac}`
}

// An amount in whole minor units of `currency`, the base unless it names
// another: `money(123456)` is 1 234,56 €, `money(5000, 'ISK')` 5 000 ISK.
// Intl formats the decimal string exactly, so no float holds it.
export const money = (minor: unknown, currency: string = base) => {
  if (minor === null || minor === undefined || minor === '') {
    return '—'
  }
  return currencyFormat(currency).format(decimalOf(minor, places(currency)) as unknown as number)
}

// The sign a label names a currency by: € for the euro, its code where it
// has no sign of its own in the French way.
export const sign = (currency: string = base) =>
  currencyFormat(currency).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency

export const date = (iso: unknown) => {
  if (!iso) {
    return '—'
  }
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? String(iso) : days.format(d)
}

const figure = new Intl.NumberFormat(locale)

// A figure as the decimal string Intl formats exactly, as SQL gives a
// numeric or as a number writes itself, so no float holds what it shows.
const exactly = (n: unknown) => String(n).trim() as unknown as number

// A decimal as SQL gives it, without its trailing zeros, by the string
// alone: a line's quantity, `2.500` reads 2.5, a VAT rate, `20.00` reads
// 20; one that is no decimal shown as it is.
export const exact = (n: unknown) => {
  if (n === null || n === undefined || n === '') {
    return '—'
  }
  const s = String(n).trim()
  const m = /^(-?\d+)\.(\d*?)0*$/.exec(s)
  return m ? (m[2] ? `${m[1]}.${m[2]}` : m[1]) : s
}

// A whole figure, grouped by thousands in the locale: a collection's
// count, a tally's whole.
export const count = (n: unknown) => (n === null || n === undefined || n === '' ? '—' : figure.format(exactly(n)))

const pct = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })

// A fraction of a whole, already in hundreds (12.5 reads 12.5%): a
// margin, a share, a burn.
export const percent = (n: unknown) => (n === null || n === undefined || n === '' ? '—' : `${pct.format(exactly(n))}%`)

const hoursFmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })

// A duration in hours: a timesheet's entry, a project's time cost.
export const hours = (n: unknown) => (n === null || n === undefined || n === '' ? '—' : `${hoursFmt.format(exactly(n))} h`)

const weekdayFmt = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })

// A day's name alone, short, as a week's header names it.
export const weekday = (iso: unknown) => {
  if (!iso) {
    return '—'
  }
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? String(iso) : weekdayFmt.format(d)
}

// A day and its wall-clock time together, as a meeting's moment reads: the
// day as `date` shows it, then its `HH:MM`, never shifted by a time zone,
// since the time is the scope's own clock, not an instant.
export const when = (at: unknown) => {
  if (!at) {
    return '—'
  }
  const s = String(at)
  const day = date(s.slice(0, 10))
  const time = s.length > 10 ? s.slice(11, 16) : undefined
  return time ? `${day}, ${time}` : day
}

// A size in bytes as a reader reads it: 812 bytes, 24 KB, 1.2 MB.
export const bytes = (n: unknown) => {
  if (n === null || n === undefined || n === '') {
    return '—'
  }
  const b = Number(n)
  if (b < 1000) {
    return `${b} ${b === 1 ? 'byte' : 'bytes'}`
  }
  const units = ['KB', 'MB', 'GB']
  let v = b / 1000
  let u = 0
  while (v >= 1000 && u < units.length - 1) {
    v /= 1000
    u++
  }
  return `${v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)} ${units[u]}`
}

const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
const aMinute = 60_000
const anHour = 60 * aMinute
const aDay = 24 * anHour
const aMonth = 30 * aDay
const aYear = 365 * aDay

// A day or a moment, read beside what happened then, as Activity's
// timeline does: close ones in minutes or hours, far ones in days,
// months or years, never the day itself.
export const relative = (iso: unknown) => {
  if (!iso) {
    return '—'
  }
  const s = String(iso)
  const d = new Date(s.length <= 10 ? `${s}T00:00:00Z` : s)
  if (Number.isNaN(d.getTime())) {
    return s
  }
  const ms = d.getTime() - Date.now()
  const abs = Math.abs(ms)
  if (abs < aMinute) {
    return rtf.format(0, 'second')
  }
  if (abs < anHour) {
    return rtf.format(Math.round(ms / aMinute), 'minute')
  }
  if (abs < aDay) {
    return rtf.format(Math.round(ms / anHour), 'hour')
  }
  if (abs < aMonth) {
    return rtf.format(Math.round(ms / aDay), 'day')
  }
  if (abs < aYear) {
    return rtf.format(Math.round(ms / aMonth), 'month')
  }
  return rtf.format(Math.round(ms / aYear), 'year')
}

const months = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' })

// A `YYYY-MM` month, as a chart's axis reads it.
export const month = (ym: string) => {
  const d = new Date(`${ym}-01T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? ym : months.format(d)
}

const named = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })

// A `YYYY-MM` month in full, as a group of rows by a date's month is
// headed.
export const monthName = (ym: string) => {
  const d = new Date(`${ym}-01T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? ym : named.format(d)
}

// The widest a date shows, of every month's last two-digit day, which a
// row's trailing date cell is sized to, so a short date and an empty one
// take the same width as the longest.
export const widest = Array.from({ length: 12 }, (_, m) => date(`2026-${String(m + 1).padStart(2, '0')}-28`)).reduce((a, b) => (b.length > a.length ? b : a))

// A hash or key, shortened to its head.
export const short = (hex: unknown, n = 10) => (hex ? `${String(hex).slice(0, n)}…` : '—')

// The currency a row names, its document's, or none where it names none.
export const currencyOf = (row: unknown): string | undefined => {
  const c = (row as { currency?: unknown } | null)?.currency
  return typeof c === 'string' && /^[A-Z]{3}$/.test(c) ? c : undefined
}

// The currency an amount of `row` is shown in: the row's own, else that
// of the document its rows are lines of, else none, the base. A total,
// with no row, is in the document's.
export const currencyIn = (row: unknown, document?: string): string | undefined => currencyOf(row) ?? document

// The currency a column's amount in `row` is shown in: the column's
// own, read from the row or shared, else the row's, else the document's.
export const cellCurrency = <R>(column: { currency?: string | ((row: R) => string | undefined) }, row: R, document?: string): string | undefined =>
  (typeof column.currency === 'function' ? column.currency(row) : column.currency) ?? currencyIn(row, document)

// Amounts summed per currency, never one figure of unlike currencies:
// each currency the rows are in, in the order first met, and the exact
// sum of its rows' whole minor units, added as bigints and refused past
// what a number holds exactly, as core db's `plus` adds them. The kit's, so a
// page sums its rows by currency as a driver groups them.
export function perCurrency<R>(rows: readonly R[], currency: (r: R) => string, amount: (r: R) => number): { currency: string; amount: number }[] {
  const by = new Map<string, bigint>()
  for (const r of rows) {
    const a = amount(r)
    if (!Number.isSafeInteger(a)) {
      throw new Error(`${a} is no whole amount a number holds exactly`)
    }
    by.set(currency(r), (by.get(currency(r)) ?? 0n) + BigInt(a))
  }
  return [...by].map(([c, sum]) => {
    if (sum > BigInt(Number.MAX_SAFE_INTEGER) || sum < -BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error(`a sum in ${c} is past what a number holds exactly`)
    }
    return { currency: c, amount: Number(sum) }
  })
}

// A sum per currency as figures, one each, labelled `label`, or `label,
// ISK` where there are several, so no figure sums unlike currencies;
// none where there is none.
export const figuresIn = (label: string, sums: readonly { currency: string; amount: number }[]) =>
  sums.map((s) => ({ label: sums.length > 1 ? `${label}, ${s.currency}` : label, value: s.amount, kind: 'money' as const, currency: s.currency }))

// Amounts per currency as one text, each in its own: `1 200,00 € · 5 000
// ISK`, a list's cell that no single currency holds; empty for none.
export const amountsIn = (sums: readonly { currency: string; amount: unknown }[] | null | undefined) =>
  (sums ?? []).map((s) => money(s.amount, s.currency)).join(' · ')

export function show(value: unknown, kind?: string, currency?: string): string {
  if (value === null || value === undefined || value === '') {
    return '—'
  }
  switch (kind) {
    case 'money':
      // In the currency its row names, its document's; the base where it
      // names none, as a total or a figure with no row.
      return money(value, currency)
    case 'date':
      return date(value)
    case 'percent':
      return percent(value)
    case 'hours':
      return hours(value)
    case 'boolean':
      return value === true || value === 'true' ? 'Yes' : 'No'
    default:
      return String(value)
  }
}

// A power by its plain name: `approve-expense` reads "Approve expense".
export const power = (code: unknown) => {
  const words = String(code ?? '').replaceAll('-', ' ')
  return words ? words[0].toUpperCase() + words.slice(1) : '—'
}

// A day as the locale types it, in figures: its parts' order and the
// marks between them.
const figures = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const parts = figures.formatToParts(new Date(Date.UTC(2026, 9, 16)))
const order = parts.flatMap((p) => (p.type === 'day' || p.type === 'month' || p.type === 'year' ? [p.type] : []))

// How a date field asks for a day, as dd/mm/yyyy in en-GB.
export const dayPattern = parts.map((p) => ({ day: 'dd', month: 'mm', year: 'yyyy' } as Record<string, string>)[p.type] ?? p.value).join('')

// An ISO day as a date field shows it.
export const typed = (iso: unknown) => {
  const d = new Date(`${String(iso ?? '').slice(0, 10)}T00:00:00Z`)
  return iso && !Number.isNaN(d.getTime()) ? figures.format(d) : ''
}

// What was typed into a date field as an ISO day: in the locale's order,
// or as an ISO day itself; null where it names no day.
export const parsed = (text: string): string | null => {
  const n = text.trim().split(/\D+/).filter(Boolean)
  if (n.length !== 3) {
    return null
  }
  const at = n[0].length === 4 ? { year: n[0], month: n[1], day: n[2] } : Object.fromEntries(order.map((k, i) => [k, n[i]]))
  const [y, m, d] = [Number(at.year), Number(at.month), Number(at.day)]
  const day = new Date(Date.UTC(y, m - 1, d))
  if (at.year.length !== 4 || day.getUTCFullYear() !== y || day.getUTCMonth() !== m - 1 || day.getUTCDate() !== d) {
    return null
  }
  return day.toISOString().slice(0, 10)
}

// A day as a calendar's cell says it aloud: Monday 16 November 2026.
const spokenDay = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
export const spoken = (iso: string) => spokenDay.format(new Date(`${iso}T00:00:00Z`))

// Today in the browser's own time, as an ISO day.
export const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
