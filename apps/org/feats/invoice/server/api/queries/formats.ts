import { country, type Format } from '@cella/org-db'
import { standard, toGobl, toUbl } from '../../../shared/models/index.ts'
import { printed } from '../../drivers/pg/invoice.ts'

// The invoice as its reader reads it, as a standard carries it, or null.
const read = async (db: Parameters<Format['read']>[0], id: string) => {
  const [found] = await printed(db, [id])
  return found ? standard(found) : null
}

// An issued invoice in UBL 2.1, as EN 16931 and Peppol BIS Billing 3.0
// lay it out, `GET /api/invoices/<id>?format=ubl`.
export const ubl: Format = {
  type: 'application/xml',
  extension: 'xml',
  read: async (db, id) => {
    const s = await read(db, id)
    return s && toUbl(s, country)
  },
}

// An issued invoice as a GOBL invoice, `GET /api/invoices/<id>?format=gobl`.
export const gobl: Format = {
  type: 'application/json',
  extension: 'json',
  read: async (db, id) => {
    const s = await read(db, id)
    return s && `${JSON.stringify(toGobl(s, country), null, 2)}\n`
  },
}
