import { atomic, call, country, DRY, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Delivering, Send, Sent } from '../../shared/models/invoice.ts'
import { message, participant, standard, Unsendable, written, type Message } from '../../shared/models/index.ts'
import type { AccessPoint, Invoices, Open } from '../ports/index.ts'
import { decided, loading, moved, version, type Loaded } from './decided.ts'
import { deliver } from './deliver.ts'

const op = 'invoice:invoice:send' satisfies keyof typeof actions

const unserved = 'Send it without a Peppol address, and deliver its UBL another way.'

// What a send naming a receiver loads of its delivery: the message the
// access point delivers, the delivery its entry asks, and the receipt its
// message already holds, null where it holds none.
interface Asked {
  message: Message
  delivering: Delivering
  received: string | null
}

// Judges the delivery a send names, before the write's transaction, and
// delivers nothing (index.md, "Delivery"): the invoice as its reader reads
// it, issued and not voided; the access point the build binds; the message
// from the coop, as that access point sends for it, to the receiver, under
// the profile the seller's country gives; refused where the receiver's
// capabilities name no such document; and whether its message already
// holds a receipt. Each refusal says what would fix it.
async function judging(to: string, { s }: Loaded, port: Invoices, access: AccessPoint | null): Promise<Asked> {
  if (s.voided) {
    throw refusal(`${s.id} was voided on ${s.voided}, and is not delivered`, 'Deliver the invoice reissued in its place.')
  }
  if (!access) {
    throw refusal('this build delivers over no Peppol access point', unserved)
  }
  const printed = await port.printed(s.id)
  if (!printed) {
    throw refusal(`${s.id} cannot be read to deliver it`)
  }
  try {
    const receiver = participant(to)
    const m = message(standard(printed), await access.sender(), receiver, country)
    if (!(await access.receives(receiver, m.document, m.process))) {
      throw refusal(`${written(receiver)} receives no Peppol BIS Billing 3.0 invoice`, 'Check the receiver\'s Peppol address, or send it another way.')
    }
    const held = await port.delivery(m.key)
    return { message: m, delivering: { access: access.name, to: written(receiver), profile: m.profile, key: m.key }, received: held?.at ?? null }
  } catch (e) {
    throw e instanceof Unsendable ? refusal(e.message, e.fix ?? 'Correct it, or send it without a Peppol address.') : e
  }
}

// What a send loads: the invoice as its reader reads it, with its circle,
// and its delivery, where it names a receiver.
type Sending = Loaded & { asked?: Asked }

// Marks the invoice sent on the verdict date: loaded as its reader, its
// delivery judged where it names a receiver; evolved by the send, judged
// by the rules, and appended only where the invoice is still sent and
// voided as it was loaded, its version. Sending twice keeps the first
// date; a voided invoice is not sent, and the send appends nothing and
// returns no day, or is refused where it names a receiver. A delivery
// whose message holds no receipt is asked in the write's transaction,
// only of an invoice not voided there, and its entry carries it,
// `delivering`; one already acknowledged is asked again of no one, and
// the send answers its receipt. The payload names the invoice's circle,
// read from it, which the guards read; a send of no invoice is refused in
// the words of its guards. `built` keeps each message its load built, by
// its key, for the send to deliver once the write commits.
export const sending = (input: Send, open: Open, access: AccessPoint | null = null, built?: Map<string, Message>): Write<Sent, Sending> => ({
  op,
  request: input,
  load: async (db) => {
    const loaded = await loading(input.invoice, open)(db)
    if (input.peppol === undefined) {
      return loaded
    }
    const asked = await judging(input.peppol, loaded, open(db), access)
    built?.set(asked.delivering.key, asked.message)
    return { ...loaded, asked }
  },
  state: async (tx, _, { s, circle, asked }) => {
    const port = open(tx)
    const by = await port.by()
    const next = decided(op, s, { invoice: s.id, sent: by.today }, by)
    if (next.sent !== s.sent && !(await port.append(next, version(s), {}))) {
      throw moved(s)
    }
    const sent: Sent = { invoice: s.id, sent: s.voided ? null : next.sent, circle }
    if (!asked) {
      return sent
    }
    if (asked.received !== null) {
      return { ...sent, delivered: asked.received }
    }
    if (!(await port.ask(s.id, asked.delivering))) {
      throw moved(s)
    }
    return { ...sent, delivering: asked.delivering }
  },
  payload: ({ invoice, sent, circle, delivering }) => ({ invoice, sent, circle, ...(delivering ? { delivering } : {}) }),
})

// What became of a delivery a send asked once its write committed: its
// receipt, or why it has none.
type Outcome = Pick<Sent, 'delivered'> | Pick<Sent, 'pending'>

// Delivers a settled send's message and records the receipt its access
// point then holds of it by `deliver`,
// a write of its own naming the send's entry it follows; a delivery with
// no receipt, its access point failing or its receipt not recorded,
// leaves the send standing and its delivery pending, in the failure's
// words, and sending it again delivers it.
async function delivered(invoice: string, m: Message, access: AccessPoint, deps: Deps, open: Open, entry: number): Promise<Outcome> {
  try {
    await access.deliver(m)
    const out = await deliver([{ invoice, key: m.key }], { ...deps, cause: entry }, open, {}, access)
    return out.applied.length ? { delivered: out.applied[0].at } : { pending: out.refused.map((r) => r.reason).join('; ') }
  } catch (e) {
    return { pending: (e as Error).message }
  }
}

// Confluent: sending twice does no harm, so each item of a call stands
// alone. Only once the call's write has committed does the access point
// deliver each delivery its entry asks, outside any transaction, each key
// once however many of its items ask it: never in a dry run, a refusal or
// a rollback, and never inside another write's transaction
// (`Deps.effect`), where the delivery stays pending. Each item's answer
// gains what became of its delivery in place, so `single` still finds
// its write's outcome.
export async function send(items: readonly Send[], deps: Deps, open: Open, o: { atomic?: boolean } = {}, access: AccessPoint | null = null): Promise<Called<Sent>> {
  const built = new Map<string, Message>()
  const called = await call(deps, op, atomic(actions[op], o.atomic), items.map((i) => sending(i, open, access, built)))
  if (!access || called.entry === null || called.entry === DRY || deps.dry || deps.effect) {
    return called
  }
  const outcomes = new Map<string, Outcome>()
  for (const sent of called.applied) {
    const m = sent.delivering && built.get(sent.delivering.key)
    if (m) {
      const outcome = outcomes.get(m.key) ?? (await delivered(sent.invoice, m, access, deps, open, called.entry))
      outcomes.set(m.key, outcome)
      Object.assign(sent, outcome)
    }
  }
  return called
}
