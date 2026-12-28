import * as codec from '../../../shared/models/codecs/mtd.ts'
import type { Filing } from '../../ports/index.ts'

// HMRC's two bases: its sandbox, where a test registration files, and its
// live API.
export const hmrc = {
  sandbox: 'https://test-api.service.hmrc.gov.uk',
  live: 'https://api.service.hmrc.gov.uk',
} as const

// What the driver is opened on: the base it calls, the bearer token of the
// OAuth grant HMRC gave the user, and the fraud prevention headers HMRC
// requires of every call, as the connection gives them; `fetch` is the
// one it sends by, the platform's unless a test hands another.
export type Grant = {
  base: string
  token: string
  fraud: Record<string, string>
  fetch?: typeof fetch
}

// The media type of version 1.0 of HMRC's VAT API.
const ACCEPT = 'application/vnd.hmrc.1.0+json'

// A VAT registration number, nine digits.
const registration = (vrn: string): string => {
  if (!/^\d{9}$/.test(vrn)) {
    throw new Error(`“${vrn}” is no VAT registration number: it is nine digits`)
  }
  return vrn
}

// The Filing port over HMRC's Making Tax Digital VAT API (index.md, "VAT
// return"), on a grant: refused without the connection method among its
// fraud prevention headers, or with a header outside HMRC's `Gov-` set.
export function mtd(grant: Grant): Filing {
  const outside = Object.keys(grant.fraud).filter((h) => !/^Gov-[A-Za-z-]+$/.test(h))
  if (outside.length > 0) {
    throw new Error(`${outside.join(', ')} is no fraud prevention header: HMRC's each begin Gov-`)
  }
  if (!grant.fraud['Gov-Client-Connection-Method']) {
    throw new Error('the grant holds no Gov-Client-Connection-Method: HMRC requires the fraud prevention headers of every call, the connection method first')
  }
  const send = grant.fetch ?? fetch
  const call = async (method: 'GET' | 'POST', path: string, body?: string): Promise<unknown> => {
    const res = await send(`${grant.base}${path}`, {
      method,
      headers: {
        ...grant.fraud,
        Accept: ACCEPT,
        Authorization: `Bearer ${grant.token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body,
    })
    const text = await res.text()
    const json: unknown = text === '' ? null : JSON.parse(text)
    if (!res.ok) {
      const e = (json ?? {}) as { code?: string; message?: string }
      throw new Error(`HMRC refused it, ${res.status} ${e.code ?? 'UNKNOWN'}: ${e.message ?? text}`)
    }
    return json
  }
  return {
    async obligations(vrn) {
      return codec.obligations(await call('GET', `/organisations/vat/${registration(vrn)}/obligations?status=O`))
    },
    async submit(vrn, periodKey, r) {
      return codec.filed(await call('POST', `/organisations/vat/${registration(vrn)}/returns`, codec.body(periodKey, r)))
    },
  }
}
