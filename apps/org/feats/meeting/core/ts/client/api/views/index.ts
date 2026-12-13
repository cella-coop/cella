import { lazy, date, icons, type App } from '@cella/org-ui'
import type { Detail, Meeting } from '../../../shared/models/meeting.ts'
import { status } from '../../../shared/models/status.ts'
import { Body } from '@cella/org-body/app'

// Its components, each fetched only by a route that draws it.
const Agenda = lazy(() => import('../../components/Agenda.svelte'))
const Create = lazy(() => import('../../components/Create.svelte'))
const Settle = lazy(() => import('../../components/Settle.svelte'))

// A meeting's day and time, as people say it.
export const when = (m: Meeting) => `${date(m.at)}, ${m.at.slice(11, 16)}`

// The feat's client side: the meetings on a calendar by the day they
// meet, a new one, and a meeting's page, holding or cancelling it: its
// content first, which the minutes' graft fills, and its agenda in a
// tab after it, reordered by dragging.
export const app: App = {
  name: 'meeting',
  collections: {
    meetings: {
      view: {
        title: 'Meetings',
        caption: 'Circles meeting: their agendas, who came, and their minutes',
        icon: icons.ChatsCircle,
        create: Create,
        columns: [
          { key: 'title', label: 'Meeting', kind: 'title', role: 'title', value: (m: Meeting) => m.title },
          { key: 'circle', label: 'Circle', kind: 'circle', role: 'sub', record: 'circles', value: (m: Meeting) => m.circle },
          { key: 'at', label: 'When', kind: 'date', role: 'meta', value: (m: Meeting) => m.at },
          { key: 'place', label: 'Place', role: 'hidden', value: (m: Meeting) => m.place },
          { key: 'items', label: 'Items', kind: 'number', role: 'hidden', value: (m: Meeting) => m.items },
          { key: 'length', label: 'Minutes', kind: 'number', role: 'hidden', value: (m: Meeting) => m.length },
          { key: 'status', label: 'Status', kind: 'status', states: status, role: 'meta', value: (m: Meeting) => m.status },
        ],
        // A month of meetings, each tinted by its circle, which the legend
        // names, so its card shows where and how it stands.
        look: { layout: 'calendar', on: 'at', span: 'month', by: 'circle', sort: { field: 'at', dir: 'asc' }, cards: ['place', 'status'] },
      },
      page: {
        eyebrow: 'Meeting',
        // Core's card inside any body, through its embed socket.
        embed: { label: 'Meeting' },
        title: (m: Detail) => m.title,
        subtitle: (m: Detail) => m.id,
        properties: (m: Detail) => [
          { label: 'Status', value: m.status, kind: 'status', states: status },
          { label: 'Circle', value: m.circle, kind: 'circle' },
          { label: 'When', value: when(m), glyph: icons.Clock },
          { label: 'Place', value: m.place || null, glyph: icons.MapPinSimple },
          ...(m.link ? [{ label: 'Link', value: m.link.replace(/^https:\/\//, '').split('/')[0], href: m.link, glyph: icons.Link }] : []),
          { label: 'Agenda', value: m.length ? `${m.items} items, ${m.length} min` : `${m.items} items`, glyph: icons.ListNumbers, lead: 'agenda' },
        ],
        activity: (m: Detail) => [
          ...(m.minuted ? [{ at: m.minuted, text: 'minutes begun' }] : []),
          ...(m.settled ? [{ at: m.settled, text: m.status }] : []),
          ...(m.scheduled ? [{ at: m.scheduled, text: 'scheduled' }] : []),
        ],
        tabs: [
          { id: 'overview', label: 'Overview' },
          { id: 'agenda', label: 'Agenda' },
        ],
        layout: 'body',
        body: Body,
        blocks: [{ tab: 'agenda', block: Agenda }],
        actions: Settle,
      },
    },
  },
}
export * as circles from './circles.ts'
