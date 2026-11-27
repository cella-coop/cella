import { refusal } from '@cella/org-db'
import { participant, written, type Message } from '../../../shared/models/index.ts'
import type { AccessPoint } from '../../ports/index.ts'

// What a suite hands its test access point: the participant it sends for,
// the participants that receive each document type under its process, by
// their identifiers, and the moment it says each message was
// acknowledged.
export interface Network {
  sender: string
  receivers: Readonly<Record<string, readonly { document: string; process: string }[]>>
  at: string
}

// What a suite reads and sets of its test access point beside the port:
// each message it delivered, in order; the key of each message it was
// asked to deliver, in order, delivered or not; and `down`, the words it
// fails in while the suite sets them, as an unreachable access point
// fails, delivering nothing.
export interface Given {
  delivered: Message[]
  tried: string[]
  down: string | null
}

// The AccessPoint port over a network a suite hands it, for the suites
// alone (index.md, "Delivery"): no build binds it. It delivers each
// message once by its key, answering its first receipt when the key comes
// again, and keeps each message it delivered, in order, for the suite to
// read, with its receipt, which it answers by the message's key; a
// message to a participant receiving none of its kind is refused as a
// receiver's access point refuses it, and every message and every
// receipt asked fails while the suite sets it `down`.
export const given = (network: Network, name = 'given'): AccessPoint & Given => {
  const receipts = new Map<string, { at: string }>()
  const receives = (to: string, document: string, process: string) =>
    (Object.hasOwn(network.receivers, to) ? network.receivers[to] : []).some((r) => r.document === document && r.process === process)
  const point: AccessPoint & Given = {
    name,
    delivered: [],
    tried: [],
    down: null,
    async sender() {
      return participant(network.sender)
    },
    async receives(to, document, process) {
      return receives(written(to), document, process)
    },
    async deliver(message) {
      point.tried.push(message.key)
      if (point.down !== null) {
        throw new Error(point.down)
      }
      const first = receipts.get(message.key)
      if (first) {
        return first
      }
      if (!receives(written(message.to), message.document, message.process)) {
        throw refusal(`${written(message.to)}'s access point takes no such document`, 'Check the receiver\'s Peppol address.')
      }
      const receipt = { at: network.at }
      receipts.set(message.key, receipt)
      point.delivered.push(message)
      return receipt
    },
    async receipt(key) {
      if (point.down !== null) {
        throw new Error(point.down)
      }
      return receipts.get(key) ?? null
    },
  }
  return point
}
