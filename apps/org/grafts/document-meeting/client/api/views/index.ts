import { mounted, extend, lazy, date, type App } from '@cella/org-ui'
import type { Minutes as Kept, OnDocument, OnMeeting } from '../../../shared/models/minutes.ts'
import { documents } from '@cella/org-document/bindings'
import { meetings } from '@cella/org-meeting/bindings'

// Its components, each fetched only by a route that draws it.
const Minutes = lazy(() => import('../../components/Minutes.svelte'))

// Where a meeting's begun minutes stand: a draft, or their latest
// version, adopted or not.
const n = (version: string | null) => version?.split('@')[1]
function stands(m: Kept): string {
  if (m.adopted) {
    return `version ${n(m.adopted)}, adopted`
  }
  return m.latest ? `version ${n(m.latest)}` : 'draft'
}

// The graft's client side: a meeting's minutes as its page's content,
// read as the document is, its agenda in the tab after them, and the
// meeting card the minutes open with; on a document's page, the meeting
// it minutes. An end its reader cannot read is Restricted, linking
// nowhere, as a Ref they cannot read shows.
export const app: App = mounted('document-meeting', [], [
  extend(meetings, {
    page: {
      // The minutes as their document's chip, once begun; before, the
      // Minutes panel says there are none.
      properties: (d: OnMeeting) =>
        !d.minutes
          ? []
          : d.minutes.document === null
            ? [{ label: 'Minutes', value: 'Restricted', lead: 'minutes' }]
            : [{ label: 'Minutes', value: stands(d.minutes), href: `/documents/${d.minutes.document}`, lead: 'minutes' }],
      blocks: [Minutes],
    },
  }),
  extend(documents, {
    page: {
      related: (d: OnDocument) =>
        !d.of ? [] : d.of.id === null ? [{ label: 'Restricted', sub: 'meeting' }] : [{ label: d.of.title, sub: `meeting, ${date(d.of.at)}`, href: `/meetings/${d.of.id}` }],
    },
  }),
])
