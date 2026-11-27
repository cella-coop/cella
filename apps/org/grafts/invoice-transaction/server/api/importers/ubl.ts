import { base, country, hundredths, rounding, single, type Imported, type Importer } from '@cella/org-db'
import { fromUbl, Unmapped } from '@cella/org-invoice/models'
import type { Line } from '@cella/org-vat'
import { issue as issuing } from '../writes.ts'

const issue = single(issuing)

const op = 'invoice:invoice:issue'

// A rate in percent as a request holds it, in hundredths; refused past two
// decimals, never rounded.
const percent = (rate: string, n: number) => {
  try {
    return hundredths(rate)
  } catch (e) {
    throw new Unmapped(`line ${n}'s VAT rate: ${(e as Error).message}`)
  }
}


// An invoice in UBL 2.1, as EN 16931 and Peppol BIS Billing 3.0 lay it
// out, from another tool, one to a file: read through the invoice's codec,
// exactly or not at all, and issued now, as the importing member,
// numbered in the coop's current series, the latest with numbers left,
// and posted, as one issued by hand is. Its number is the other tool's,
// which labels its line; it is due the day it names, refused where that
// day is before the one it is issued. A line whose amount
// is not its quantity times its price exactly, a total that does not add
// up, VAT the coop would round otherwise, a rate past two decimals and a
// currency but the coop's are refused, never rounded.
export const ubl: Importer = {
  title: 'An invoice to issue, in UBL',
  formats: 'UBL 2.1 Invoice, as EN 16931 and Peppol BIS Billing 3.0 lay it out, one invoice to a file',
  read: async (text, db) => {
    let label = 'the invoice'
    try {
      const read = fromUbl(text, rounding, country)
      label = read.id
      if (read.currency !== base) {
        return [{ line: 1, label, op, refused: `it is in ${read.currency}, and the coop issues its invoices in ${base}` }]
      }
      const lines = read.lines.map((l, n): Line => ({ description: l.description, quantity: l.quantity, unit_price: l.unit_price, vat_rate: percent(l.vat_rate, n + 1) }))
      const { rows: [{ today }] } = await db.query<{ today: string }>("SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today")
      if (read.due && read.due < today) {
        return [{ line: 1, label, op, refused: `it is due ${read.due}, before ${today}, the day it is issued; give it a due date on or after ${today}` }]
      }
      const { rows: series } = await db.query<{ name: string }>('SELECT name FROM invoice.numbering WHERE until IS NULL OR next <= until ORDER BY name DESC LIMIT 1')
      if (!series[0]) {
        return [{ line: 1, label, op, refused: 'the coop has no invoice series to number it in' }]
      }
      const input = {
        series: series[0].name,
        bill_to: read.bill_to,
        bill_address: read.bill_address ?? '',
        label: read.label || read.lines[0].description,
        ...(read.due ? { due: read.due } : {}),
        lines,
      }
      const imported: Imported = { line: 1, label, op, run: (deps) => issue(input, deps) }
      return [imported]
    } catch (e) {
      if (e instanceof Unmapped) {
        return [{ line: 1, label, op, refused: (e as Error).message }]
      }
      throw e
    }
  },
}
