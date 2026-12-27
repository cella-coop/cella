import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { actions, type Link } from '../../shared/models/commands.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'

const op = 'invoice-project:invoice:link' satisfies keyof typeof actions

// What a link loads as its reader, before the write's transaction: its
// invoice and its project, each not there, or one they cannot read, refused
// in the same words as the graft's trigger refuses one not there, so a
// refusal never tells that either exists.
const loading = (input: Link, open: Open) => async (db: Db): Promise<void> => {
  const ends = await open(db).ends(input.invoice, input.project)
  if (!ends.invoice) {
    throw refusal(`no invoice ${input.invoice}`)
  }
  if (!ends.project) {
    throw refusal(`no project ${input.project}`)
  }
}

// One invoice's project, the one it charges; naming another moves it. It
// loads, evolves and appends (architecture/code.md, "Handlers"), as expense's
// grafts do: the invoice and its charge loaded, an invoice not there
// refused before anything is written, in the words of the graft's
// trigger; the command read as its domain event, `charged`, by the actor
// on the verdict date, and evolved on the charge loaded; and the charge
// evolve leaves appended. Invoice-project declares no rules: its trigger
// refuses a project that does not exist as the notary settles the
// write, the authority. The payload names the invoice's circle, which
// the guards read. It reaches the database only through the Charges
// port, which `open` opens on the reader's connection for the ends and on
// the write's transaction for the rest; the api hands it the pg driver.
export const linking = (input: Link, open: Open): Write<Link & { circle?: string }> => ({
  op,
  request: input,
  load: loading(input, open),
  state: async (tx) => {
    const charges = open(tx)
    const { invoice, charged, by } = await charges.load(input.invoice)
    if (!invoice) {
      throw refusal(`no invoice ${input.invoice}`)
    }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { invoice: invoice.id, project: input.project }, v: versions })!
    const next = evolve(new Map(charged ? [[charged.invoice, charged]] : []), e).get(invoice.id)!
    await charges.append(next)
    return { ...next, circle: invoice.circle }
  },
  payload: (v) => ({ ...v }),
})

// Names the projects invoices bill, each item alone, as its label
// declares; an invoice named twice in a call ends charged as its later
// item says.
export async function link(items: readonly Link[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Link & { circle?: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => linking(i, open)))
}
