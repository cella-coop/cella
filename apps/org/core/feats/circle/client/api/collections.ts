import { icons, power, collection, tabs } from '@cella/org-ui'
import { tones, type Circle, type Standing } from '../../shared/models/circle.ts'
import { cap, covers } from '../components/words.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

// The circles, none within another, as a gallery.
export const circles = collection<Circle>('circles', {
  title: 'Circles',
  // A group, as each circle is; a person wears one person.
  icon: icons.Users,
  look: { layout: 'gallery' },
  columns: [
    { key: 'name', label: 'Circle', kind: 'title', role: 'title', value: (c: Circle) => c.name },
    { key: 'purpose', label: 'Purpose', role: 'sub', value: (c: Circle) => c.purpose },
    { key: 'procedure', label: 'Decides by', kind: 'badge', role: 'meta', value: (c: Circle) => c.procedure },
  ],
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const circlesTabs = tabs({ overview: 'Overview', roles: 'Roles', policies: 'Policies', settings: 'Settings' })

// The mandates, each grant of a power: a permission, so a page of
// Settings, the coop's, under Organization, and no menu item of the
// coop's layout.
export const mandates = collection<Standing>('mandates', {
  group: 'platform',
  subgroup: 'Organization',
  title: 'Mandates',
  caption: 'Each grant of a power, issued down from the assembly',
  icon: icons.TreeStructure,
  columns: [
    { key: 'power', label: 'Power', kind: 'title', role: 'title', value: (m: Standing) => power(m.power) },
    // A circle granted one wears its icon, in the row and in the
    // group's header; a role every circle has, the circles' own.
    { key: 'granteeName', label: 'Granted to', kind: 'circle', role: 'sub', value: (m: Standing) => (m.grantee === m.circle ? m.grantee : m.granteeName) },
    { key: 'cap', label: 'Cap', role: 'meta', value: (m: Standing) => cap(m) },
    { key: 'scope', label: 'Covers', value: (m: Standing) => covers(m) },
    { key: 'issuer', label: 'Issued by', kind: 'circle', role: 'meta', value: (m: Standing) => m.issuer },
    { key: 'state', label: 'State', kind: 'badge', role: 'meta', value: (m: Standing) => m.state, tone: (m: Standing) => tones[m.state] },
  ],
  // Read by who holds them: grouped by whom each is granted to, the
  // circle that issued it a chip on its row (the operator, 20 Nov).
  look: { by: 'granteeName', sort: { field: 'power', dir: 'asc' } },
})
