import { lazy, icons, short, page, type ViewHandle } from '@cella/org-ui'
import { tone, type Page } from '../../../shared/models/document.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { documents, documentsTabs } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Comment = lazy(() => import('../../components/Comment.svelte'))
const Draft = lazy(() => import('../../components/Draft.svelte'))
const History = lazy(() => import('../../components/History.svelte'))
const Save = lazy(() => import('../../components/Save.svelte'))

const documentPage = page<Page>(documents, {
  eyebrow: 'Document',
  title: (d: Page) => d.title,
  subtitle: (d: Page) => d.id,
  // Its versions, updates and comments are counted by its Versions
  // tab and its Activity, so it keeps no figures.
  properties: (d: Page) => [
    { label: 'Adopted', value: d.adopted ?? 'not adopted', kind: 'badge', tone: tone(!!d.adopted), lead: d.adopted ? 'adopted' : undefined },
    { label: 'Draft hash', value: short(d.hash, 16), kind: 'mono', glyph: icons.Fingerprint, lead: 'draft' },
  ],
  activity: (d: Page) => [
    ...d.updates.slice(0, 12).map((u) => ({ at: u.at, who: u.author ?? undefined, text: `${u.author ? 'edited' : 'carried over'}, receipt ${u.receipt}` })),
  ],
  // The draft is the content; its saved versions, the data central to
  // it, a tab after it.
  tabs: [documentsTabs.draft, documentsTabs.versions],
  layout: 'body',
  body: Draft,
  blocks: [{ tab: documentsTabs.versions, block: History }],
  comment: Comment,
  actions: Save,
  // Its New version's save shows its result at once, by its own evolve.
  intends: intended,
})

// The feat's client side, by core's specs, which the shell mounts.
export const views: ViewHandle[] = [documents, documentPage]
