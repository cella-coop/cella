import { lazy, icons, short, type App } from '@cella/org-ui'
import { tone, type Listed, type Page } from '../../../shared/models/document.ts'
import { intended } from '../../../shared/models/evolve.ts'

// Its components, each fetched only by a route that draws it.
const Comment = lazy(() => import('../../components/Comment.svelte'))
const Create = lazy(() => import('../../components/Create.svelte'))
const Draft = lazy(() => import('../../components/Draft.svelte'))
const History = lazy(() => import('../../components/History.svelte'))
const Save = lazy(() => import('../../components/Save.svelte'))

// The feat's client side: the documents, and a document's page with its
// draft in the block editor, saved as a version from its header, the
// comments on its versions under it, and its versions in a tab; a
// version saved shows at once, by its evolve.
export const app: App = {
  name: 'document',
  collections: {
    documents: {
      view: {
        title: 'Documents',
        icon: icons.FileText,
        create: Create,
        columns: [
          { key: 'title', label: 'Document', kind: 'title', role: 'title', value: (d: Listed) => d.title },
          { key: 'id', label: 'Id', kind: 'mono', role: 'hidden', value: (d: Listed) => d.id },
          { key: 'circle', label: 'Circle', kind: 'circle', role: 'hidden', value: (d: Listed) => d.circle },
          { key: 'versions', label: 'Versions', kind: 'number', role: 'hidden', value: (d: Listed) => d.versions },
          { key: 'edited', label: 'Edited', kind: 'date', role: 'meta', value: (d: Listed) => d.edited },
          {
            key: 'adopted',
            label: 'Adopted',
            kind: 'badge',
            role: 'meta',
            value: (d: Listed) => d.adopted,
            tone: (d: Listed) => tone(!!d.adopted),
          },
        ],
        // Each circle's own texts, the latest edited first.
        look: { by: 'circle', sort: { field: 'edited', dir: 'desc' } },
      },
      page: {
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
        tabs: [
          { id: 'draft', label: 'Draft' },
          { id: 'versions', label: 'Versions' },
        ],
        layout: 'body',
        body: Draft,
        blocks: [{ tab: 'versions', block: History }],
        comment: Comment,
        actions: Save,
        // Its New version's save shows its result at once, by its own evolve.
        intends: intended,
      },
    },
  },
}
