import { lazy, icons, collection, tabs } from '@cella/org-ui'
import type { Motion } from '../../shared/models/motion.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

// The collection's handle, in a module of its own so the feat's parts
// extend it by its import (architecture/axioms.md, "IV. Composition").

const Create = lazy(() => import('../components/Create.svelte'))

// The motions, open first, and a new one with what it decides.
export const motions = collection<Motion>('motions', {
  title: 'Motions',
  icon: icons.Scales,
  create: Create,
  columns: [
    { key: 'title', label: 'Motion', kind: 'title', role: 'title', value: (d: Motion) => d.title },
    { key: 'id', label: 'Id', kind: 'mono', role: 'hidden', value: (d: Motion) => d.id },
    { key: 'circle', label: 'Circle', kind: 'circle', role: 'meta', value: (d: Motion) => d.circle },
    { key: 'method', label: 'Method', role: 'hidden', value: (d: Motion) => d.method },
    { key: 'procedure', label: 'Procedure', kind: 'badge', role: 'hidden', value: (d: Motion) => d.procedure },
    { key: 'deadline', label: 'Deadline', kind: 'date', role: 'meta', value: (d: Motion) => d.deadline },
    { key: 'template', label: 'Template', kind: 'mono', role: 'hidden', value: (d: Motion) => d.template },
  ],
  // By circle, the nearest deadline first; membership-motion's state
  // makes it a board.
  look: { by: 'circle', sort: { field: 'deadline', dir: 'asc' } },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const motionsTabs = tabs({ overview: 'Overview', stances: 'Stances', effects: 'Effects' })
