import type { Db } from '@cella/org-db'
import type { Filed, VatReturn } from '../../shared/models/vat-return.ts'
import type { Filing, OpenEntries } from '../ports/index.ts'

// A VAT return for the days from `start` to `finish`, read from the
// journal as its caller reads it, through the Entries port opened on
// their connection (index.md, "VAT return").
export async function vatReturn(db: Db, start: string, finish: string, open: OpenEntries): Promise<VatReturn> {
  return open(db).vatReturn(start, finish)
}

// Files the return of one period with HMRC: the period is HMRC's
// obligation's under the key, never one typed, and its return is read
// from the journal for its dates, then submitted, finalised. A key HMRC
// holds no open obligation under is refused before anything is sent.
export async function file(
  db: Db,
  asked: { vrn: string; periodKey: string },
  filing: Filing,
  open: OpenEntries,
): Promise<{ start: string; end: string; return: VatReturn; filed: Filed }> {
  const due = (await filing.obligations(asked.vrn)).find((o) => o.periodKey === asked.periodKey && o.status === 'O')
  if (!due) {
    throw new Error(`HMRC holds no open obligation under ${asked.periodKey} for ${asked.vrn}: file a period HMRC lists as open`)
  }
  const r = await vatReturn(db, due.start, due.end, open)
  const filed = await filing.submit(asked.vrn, asked.periodKey, r)
  return { start: due.start, end: due.end, return: r, filed }
}
