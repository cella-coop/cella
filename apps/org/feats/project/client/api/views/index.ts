import { lazy, icons, recordIcon, recordIcons, card, page, type ViewHandle } from '@cella/org-ui'
import type { Detail } from '../../../shared/models/project.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'
import { projects, projectsTabs, tones, progress } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Archive = lazy(() => import('../../components/Archive.svelte'))
const Budget = lazy(() => import('../../components/Budget.svelte'))
const Milestones = lazy(() => import('../../components/Milestones.svelte'))
const Comments = lazy(() => import('../../components/Comments.svelte'))

const projectCard = card(projects, ['progress', 'due'])

const projectPage = page<any>(projects, {
  comment: Comments,
  eyebrow: 'Project',
  title: (p: Detail) => p.title,
  subtitle: (p: Detail) => p.id,
  summary: (p: Detail) => p.summary,
  // Its state, its circle, its client and project members (the grafts'), then
  // its dates, each placed by its kind; Created, Updated and by whom
  // sit in their own History at the drawer's foot instead, kept off
  // this page's crowded top (`history: false`, below).
  properties: (p: Detail) => [
    // Its own icon, a cosmetic setting, picked in its popover.
    { label: 'Icon', value: recordIcons.find((i) => i.slug === p.icon)?.name ?? null, icon: recordIcon(p.icon), ink: p.title, edit: { kind: 'icon' as const, write: 'icon', field: 'icon', current: p.icon } },
    { label: 'State', value: p.archived ? 'archived' : p.state, kind: 'badge', tone: p.archived ? 'neutral' : tones[p.state] },
    { label: 'Next', value: p.next, glyph: icons.ArrowRight, lead: 'next' },
    { label: 'Circle', value: p.circle, kind: 'circle' as const },
    { label: 'Started', value: p.started, kind: 'date' },
    { label: 'Due', value: p.due, kind: 'date' },
    ...(p.archived ? [{ label: 'Archived', value: p.archived, kind: 'date' as const }] : []),
  ],
  // Its budget, set on its Budget tab, and its progress where it has
  // milestones, before what the grafts spend of it.
  figures: (p: Detail) => [
    { label: 'Budget', currency: p.currency, value: p.budget, kind: 'money' },
    ...(p.total ? [{ label: 'Milestones', value: progress(p) }] : []),
  ],
  history: false,
  activity: (p: Detail) => [
    ...p.milestones.filter((m) => m.completed).map((m) => ({ at: m.completed ?? '', text: `completed ${m.title}` })),
    { at: p.started, text: 'started' },
  ],
  tabs: [projectsTabs.overview, projectsTabs.tasks, projectsTabs.milestones, projectsTabs.budget],
  layout: 'body',
  body: Body,
  blocks: [
    { tab: projectsTabs.milestones, block: Milestones },
    { tab: projectsTabs.budget, block: Budget },
  ],
  actions: Archive,
  // Its forms' writes show their result at once, by its own evolve.
  intends: intended,
})

// Its views by core's specs, which the shell mounts.
export const views: ViewHandle[] = [projects, projectPage, projectCard]
