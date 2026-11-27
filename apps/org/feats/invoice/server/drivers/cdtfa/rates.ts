import { refusal } from '@cella/org-db'
import type { Destination, Rated } from '../../../shared/models/invoice.ts'
import type { Rates } from '../../ports/index.ts'

// The Rates port over California's Department of Tax and Fee
// Administration's public rate service, `GetRateByAddress`, free and
// keyless (index.md, "Sales tax"). It gives the rate in force on the day
// it is asked, which is the issue's verdict date, so the rate is read for
// the day the issue names. `CELLA_CDTFA_URL` points it at another host, as
// the e2e suites' stand-in does.

const service = 'cdtfa'
const host = 'https://services.maps.cdtfa.ca.gov'
const checked = 'Check the street, city and ZIP code.'

// The service's answer, each rate kept as the digits it was written in.
interface Answer {
  taxRateInfo?: { rate?: string; jurisdiction?: string; city?: string; county?: string; tac?: string }[]
  geocodeInfo?: { confidence?: string; formattedAddress?: string }
  errors?: { message?: string }[]
}

// A fraction as the service writes it, `0.09375`, in percent by its
// digits, `9.375`, never through a float; null past three decimals of a
// percent, which a line's rate does not hold, or for anything but digits.
export function percent(fraction: string): string | null {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(fraction)
  if (!m) {
    return null
  }
  const frac = (m[2] ?? '').padEnd(2, '0')
  const whole = `${m[1]}${frac.slice(0, 2)}`.replace(/^0+(?=\d)/, '')
  const rest = frac.slice(2).replace(/0+$/, '')
  return rest.length > 3 ? null : rest ? `${whole}.${rest}` : whole
}

// Reads the answer, each `rate` as the source text JSON wrote it in.
const read = (body: string): Answer =>
  JSON.parse(body, ((key: string, value: unknown, context?: { source?: string }) =>
    key === 'rate' && typeof value === 'number' ? context?.source : value) as Parameters<typeof JSON.parse>[1])

export const cdtfa = (base: string = process.env.CELLA_CDTFA_URL || host): Rates => ({
  async rate(at: Destination, day: string): Promise<Rated> {
    if (![at.street, at.city, at.zip].every((v) => v?.trim())) {
      throw refusal('a destination names its street, city and ZIP code', checked)
    }
    const url = new URL('/api/taxrate/GetRateByAddress', base)
    url.search = new URLSearchParams({ address: at.street.trim(), city: at.city.trim(), zip: at.zip.trim() }).toString()
    let body: string
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { accept: 'application/json' } })
      body = await res.text()
    } catch {
      throw refusal('California\'s tax agency\'s rate service did not answer', 'Issue it again in a moment, or leave the destination out and type each line\'s rate.')
    }
    let answer: Answer
    try {
      answer = read(body)
    } catch {
      throw refusal('California\'s tax agency\'s rate service answered with no rate', 'Issue it again in a moment, or leave the destination out and type each line\'s rate.')
    }
    if (answer.errors?.length) {
      throw refusal(`California's tax agency's rate service refused the address: ${answer.errors.map((e) => e.message ?? '').join(' ').trim()}`, checked)
    }
    // A placing of less than its highest confidence lands on whatever
    // address is nearest, so only `High` is a rate for this one.
    const confidence = answer.geocodeInfo?.confidence ?? 'none'
    if (confidence !== 'High') {
      throw refusal(`California's tax agency places this address only with ${confidence.toLowerCase()} confidence`, checked)
    }
    const info = answer.taxRateInfo?.[0]
    const rate = info?.rate === undefined ? null : percent(info.rate)
    if (!info || rate === null) {
      throw refusal('California\'s tax agency gives no rate at this address', checked)
    }
    const jurisdiction = info.jurisdiction?.trim() || info.city?.trim() || info.county?.trim() || ''
    if (!jurisdiction) {
      throw refusal('California\'s tax agency names no jurisdiction at this address', checked)
    }
    return { service, jurisdiction, code: info.tac ?? '', rate, day }
  },
})
