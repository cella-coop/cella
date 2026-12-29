import { icons, collection, tabs } from '@cella/org-ui'
import type { Person } from '../../shared/models/person.ts'
import { columns } from '../components/devices.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

// Everyone the coop knows.
export const people = collection<Person>('people', {
  title: 'People',
  caption: 'Everyone the coop knows: its members and its workers, each by the address they sign with.',
  // One person, as each record of it is; a circle wears a group.
  icon: icons.User,
  columns: [
    { key: 'name', label: 'Name', kind: 'title', role: 'title', value: (p: Person) => p.name },
    { key: 'address', label: 'Address', kind: 'text', role: 'hidden', value: (p: Person) => p.address },
  ],
  look: { sort: { field: 'name', dir: 'asc' } },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const peopleTabs = tabs({ overview: 'Overview', membership: 'Membership', work: 'Work', authority: 'Authority' })
