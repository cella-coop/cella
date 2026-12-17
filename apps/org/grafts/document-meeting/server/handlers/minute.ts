import type { Refused, Settled } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import { creating } from '@cella/org-document/api'
import type { Fragment } from '@cella/org-body/models'
import { meeting as read, minuting } from '@cella/org-meeting/api'
import { decide } from '@cella/org-models'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Minute, Minuted } from '../../shared/models/minutes.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const text = (t: string) => (t ? [{ text: t }] : [])

// The blocks minutes open with: their title, the meeting's card, who was
// present, and a heading for each item of the agenda, each to be written
// under.
function opening(meeting: string, title: string, items: string[]): Fragment[] {
  return [
    { type: 'heading', level: 1, runs: text(`Minutes, ${title}`), children: [] },
    { type: 'embed', embed: 'meetings', ref: meeting, runs: [], children: [] },
    { type: 'heading', level: 2, runs: text('Present'), children: [] },
    { type: 'paragraph', runs: [], children: [] },
    ...items.flatMap((item, i): Fragment[] => [
      { type: 'heading', level: 2, runs: text(`${i + 1}. ${item}`), children: [] },
      { type: 'paragraph', runs: [], children: [] },
    ]),
  ]
}

// Begins a meeting's minutes, the meeting feat's write, by its own load,
// evolve and append, in a document kept for them: the minutes the
// meeting keeps loaded, and the first time, the document started, its
// draft opening on the meeting's card and agenda as the actor's edit;
// the command read as its domain event, `kept`, by the actor on the
// verdict date, and evolved from none; judged by document-meeting's rule
// over the minutes evolve made, in the rule's words; and appended, in
// the same transaction under the same verdict. After that, the minutes
// are the document already kept, and nothing is appended. The entry
// carries the creation as the document feat's `creating` would log it,
// so its fold starts the document as this write did.
// `document_meeting.keeps` judges it again as the notary settles it,
// the authority.
export async function minute(input: Minute, deps: Deps, open: Open): Promise<Settled<Minuted> | Refused> {
  const w = minuting(input)
  let created: Record<string, unknown> | null = null
  return write(deps, {
    op: w.op,
    request: input,
    state: async (tx, proof) => {
      const minuted = await w.state(tx, proof)
      const port = open(tx)
      const { minutes: kept, by } = await port.load(input.meeting)
      if (kept) {
        return { ...minuted, document: kept.document, digest: null }
      }
      const m = await read(tx, input.meeting)
      if (!m) {
        throw refusal(`no meeting ${input.meeting}`)
      }
      const blocks = opening(m.id, m.title, m.agenda.map((i) => i.title))
      const c = creating({ id: `minutes-${m.id}`, title: `Minutes, ${m.title}`, blocks }, deps.actor)
      const started = await c.state(tx, proof)
      created = c.payload(started)
      const e = event({ n: 0, op: w.op, actor: by.actor, date: by.today, payload: { meeting: m.id, created: { document: started.document } }, v: versions })!
      const next = evolve(new Map(), e).get(m.id)!
      const refused = decide(rules, w.op, { named: started.document, minutes: next.document })
      if (refused) {
        throw refusal(refused.refuse.reason, refused.refuse.fix)
      }
      await port.append(next)
      return { ...minuted, document: next.document, digest: started.digest }
    },
    // The minutes' opening embeds, the meeting's card, are the document's
    // Refs, which core's reference index restates from the entry's `refs`.
    payload: (v) => ({ ...w.payload(v), document: v.document, digest: v.digest, created, ...(created?.refs ? { refs: created.refs } : {}) }),
  })
}
