import { refusal } from '@cella/org-db'
import type { Destination, Rated } from '../../../shared/models/invoice.ts'
import type { Rates } from '../../ports/index.ts'

// A rate as a suite hands it: the rate in percent, `10.75`, the
// jurisdiction and its code.
export type Given = Pick<Rated, 'rate' | 'jurisdiction' | 'code'>

// The Rates port over the rates a suite hands it by ZIP code, for the
// suites alone (index.md, "Sales tax"): no build binds it, and a ZIP code
// it holds no rate for is refused as a rate service refuses an address.
export const given = (rates: Readonly<Record<string, Given>>, service = 'given'): Rates => ({
  async rate(at: Destination, day: string): Promise<Rated> {
    const held = Object.hasOwn(rates, at.zip) ? rates[at.zip] : undefined
    if (!held) {
      throw refusal(`${service} gives no rate at this address`, 'Check the street, city and ZIP code.')
    }
    return { service, ...held, day }
  },
})
