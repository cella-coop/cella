import { bounded, confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // numbered in a series; the server's own until rung 2 gives devices
  // theirs; each invoice of a call stands alone, one refused spending no
  // number
  'invoice:invoice:issue': bounded('series', { power: 'issue-invoice', atomic: false }),
  // to a client, or to a peer coop; sending twice does no harm, so each
  // item alone
  'invoice:invoice:send': confluent({ power: 'issue-invoice', atomic: false }),
  // an access point's receipt of a send's message, written once the send
  // has committed; the first receipt of a key is kept, so each item alone
  'invoice:invoice:deliver': confluent({ power: 'issue-invoice', atomic: false }),
  // payments add up; an overpayment becomes a credit, and the same
  // bank reference recorded twice merges into one; each item alone
  'invoice:invoice:payment': confluent({ power: 'record-receipt', atomic: false }),
  // ordered against the payments; a call voided whole or not
  'invoice:invoice:void': ordered({ power: 'issue-invoice', atomic: true }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'invoice:body:save': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
