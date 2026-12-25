import { lazy, icons, power, recordIcon, recordIcons, card, page, type ViewHandle } from '@cella/org-ui'
import { tones, type Detail, type Provenance } from '../../../shared/models/circle.ts'
import { cap, covers } from '../../components/words.ts'
import { circles, circlesTabs, mandates } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Chain = lazy(() => import('../../components/Chain.svelte'))
const Roles = lazy(() => import('../../components/Roles.svelte'))
const Structure = lazy(() => import('../../components/Structure.svelte'))
const View = lazy(() => import('../../components/View.svelte'))

// Each card says the circle's purpose.
const circleCard = card(circles, ['purpose'])

// A circle's page with its roles and the circles the mandates link it
// to; the mandates granted to it and its roles are its Settings tab's,
// which motion fills.
const circlePage = page<Detail>(circles, {
  eyebrow: 'Circle',
  actions: View,
  title: (c: Detail) => c.name,
  subtitle: (c: Detail) => c.id,
  summary: (c: Detail) => c.purpose,
  properties: (c: Detail) => [
    { label: 'Icon', value: recordIcons.find((i) => i.slug === c.icon)?.name ?? null, icon: recordIcon(c.icon), ink: c.name, edit: { kind: 'icon' as const, write: 'icon', field: 'icon', current: c.icon } },
    // Its id is the reference under its title.
    ...(c.assembly ? [{ label: 'The assembly holds every power', value: 'the assembly', kind: 'badge' as const, tone: 'accent' as const }] : []),
    { label: 'Decides by', value: c.procedure, glyph: icons.Scales, lead: 'decides by' },
  ],
  related: (c: Detail) => [
    ...c.issuers.map((k) => ({ label: k.name, sub: 'issued its mandates', href: `/circles/${k.id}` })),
    ...c.issued.map((k) => ({ label: k.name, sub: 'holds mandates it issued', href: `/circles/${k.id}` })),
  ],
  // Its purpose first, then its roles, with the seats membership fills
  // them by; the policies in force, and its settings, its terms, the
  // roles a motion makes and the mandates granted to them, which the
  // extenders fill.
  tabs: [circlesTabs.overview, circlesTabs.roles, circlesTabs.policies, circlesTabs.settings],
  // A circle keeps no body; its overview is its purpose, then its
  // roles summarised.
  layout: 'panels',
  blocks: [Roles, { tab: circlesTabs.roles, block: Structure }],
})

// A mandate's page, showing the chain it was issued down from the
// assembly, and what was issued under it.
const mandatePage = page<Provenance>(mandates, {
  eyebrow: 'Mandate',
  title: (m: Provenance) => `${power(m.power)}, to ${m.granteeName}`,
  // Its power is its title's; its state's day only where it is not
  // the day it starts.
  properties: (m: Provenance) => [
    { label: 'State', value: m.state, kind: 'badge', tone: tones[m.state] },
    ...(String(m.since).slice(0, 10) === String(m.from).slice(0, 10) ? [] : [{ label: 'Since', value: m.since, kind: 'date' as const, lead: `${m.state} since` }]),
    { label: 'Granted to', value: m.granteeName, lead: 'to', ...(m.circle ? { href: `/circles/${m.circle}` } : {}) },
    // Its cap in words, as the chain says it: a figure alone would
    // not say what it bounds.
    { label: 'Cap', value: cap(m), glyph: icons.Wallet },
    { label: 'Covers', value: covers(m), glyph: icons.CirclesThree, lead: 'covers' },
    { label: 'From', value: m.from, kind: 'date' },
    ...(m.until ? [{ label: 'Until', value: m.until, kind: 'date' as const }] : []),
    ...(m.procedure ? [{ label: 'Decided by', value: m.procedure, glyph: icons.Scales, lead: 'decided by' }] : []),
    { label: 'Issued by', value: m.issuerName, href: `/circles/${m.issuer}`, lead: 'issued by' },
  ],
  layout: 'panels',
  blocks: [Chain],
})

// The feat's client side, by core's specs, which the shell mounts.
export const views: ViewHandle[] = [circles, circleCard, circlePage, mandates, mandatePage]
