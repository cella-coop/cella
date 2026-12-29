import { lazy, icons, collection, tabs } from '@cella/org-ui'
import { tone, type Listed } from '../../shared/models/document.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

const Create = lazy(() => import('../components/Create.svelte'))

// The feat's client side: the documents, and a document's page with its
// draft in the block editor, saved as a version from its header, the
// comments on its versions under it, and its versions in a tab; a
// version saved shows at once, by its evolve.
export const documents = collection<Listed>('documents', {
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
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const documentsTabs = tabs({ draft: 'Draft', versions: 'Versions' })
