import { lazy, date, icons, page, card, type ViewHandle } from '@cella/org-ui'
import { meetings, meetingsTabs } from '../collections.ts'
import type { Detail, Meeting } from '../../../shared/models/meeting.ts'
import { status } from '../../../shared/models/status.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'

// Its components, each fetched only by a route that draws it.
const Agenda = lazy(() => import('../../components/Agenda.svelte'))
const Settle = lazy(() => import('../../components/Settle.svelte'))

// A meeting's day and time, as people say it.
export const when = (m: Meeting) => `${date(m.at)}, ${m.at.slice(11, 16)}`

// Its card names the place it meets and how it stands.
const meetingCard = card(meetings, ['place', 'status'])

// A meeting's page, holding or cancelling it: its content first, which
// the minutes' graft fills, and its agenda in a tab after it, reordered
// by dragging. What it reads, the meeting with its body, is untyped, as
// an App's page's is.
const meetingPage = page<any>(meetings, {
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
  tabs: [meetingsTabs.overview, meetingsTabs.agenda],
  layout: 'body',
  body: Body,
  blocks: [{ tab: meetingsTabs.agenda, block: Agenda }],
  actions: Settle,
  // Its hold and cancel show their result at once, by its own evolve.
  intends: intended,
})

// The feat's client side, by core's specs, which the shell mounts.
export const views: ViewHandle[] = [meetings, meetingPage, meetingCard]
export * as circles from './circles.ts'
