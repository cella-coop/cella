import type { App, Embed } from '@cella/org-ui'
import type { OnMotion, OnDocument } from '../../../shared/models/adoption.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { documents } from '@cella/org-document/bindings'
import { motions, motionsTabs } from '@cella/org-motion/bindings'

// Its components, each fetched only by a route that draws it.
const Adoption = lazy(() => import('../../components/Adoption.svelte'))
const Linked = lazy(() => import('../../components/Linked.svelte'))

// The graft's client side: the version a motion adopts, in full on the
// motion's overview, and on a document's page the motions that adopt
// its versions; and the documents a motion's discussion links, drawn
// inside its messages.
export const app: App = mounted('document-motion', [], [
  extend(motions, {
    page: {
      properties: (d: OnMotion) => [
        ...d.adopting.map((x) => ({ label: x.adopted ? 'Adopted' : 'Adopts', value: x.version, kind: 'mono' as const, href: `/documents/${x.document}`, lead: x.adopted ? 'adopted' : 'adopts' })),
        // Each option's document, at the version it pins, opening its
        // versions, never its latest; Restricted to a reader of none.
        ...d.pinned.map((p) =>
          p.document ? { label: `Option ${p.n}`, value: `${p.title}, ${p.version}`, href: `/documents/${p.document}?tab=versions` } : { label: `Option ${p.n}`, value: 'Restricted' },
        ),
      ],
      related: (d: OnMotion) => d.adopting.map((x) => ({ label: x.name, sub: x.version, href: `/documents/${x.document}` })),
      blocks: [{ tab: motionsTabs.overview, block: Adoption }],
      // The documents a message of its discussion links.
      embeds: { document: { label: 'Document', block: Linked } satisfies Embed<OnMotion> },
    },
  }),
  extend(documents, {
    page: {
      related: (d: OnDocument) =>
        d.asked.map((x) => ({ label: x.title, sub: `${x.motion}, ${x.adopted ? 'adopted' : 'to adopt'} ${x.version}`, href: `/motions/${x.motion}` })),
    },
  }),
])
