import type { App, Embed } from '@cella/org-ui'
import type { OnMotion, OnDocument } from '../../../shared/models/adoption.ts'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Adoption = lazy(() => import('../../components/Adoption.svelte'))
const Linked = lazy(() => import('../../components/Linked.svelte'))

// The graft's client side: the version a motion adopts, in full on the
// motion's overview, and on a document's page the motions that adopt
// its versions; and the documents a motion's discussion links, drawn
// inside its messages.
export const app: App = {
  name: 'document-motion',
  extends: {
    motions: {
      page: {
        properties: (d: OnMotion) =>
          d.adopting.map((x) => ({ label: x.adopted ? 'Adopted' : 'Adopts', value: x.version, kind: 'mono' as const, href: `/documents/${x.document}`, lead: x.adopted ? 'adopted' : 'adopts' })),
        related: (d: OnMotion) => d.adopting.map((x) => ({ label: x.name, sub: x.version, href: `/documents/${x.document}` })),
        blocks: [{ tab: 'overview', block: Adoption }],
        // The documents a message of its discussion links.
        embeds: { document: { label: 'Document', block: Linked } satisfies Embed<OnMotion> },
      },
    },
    documents: {
      page: {
        related: (d: OnDocument) =>
          d.asked.map((x) => ({ label: x.title, sub: `${x.motion}, ${x.adopted ? 'adopted' : 'to adopt'} ${x.version}`, href: `/motions/${x.motion}` })),
      },
    },
  },
}
