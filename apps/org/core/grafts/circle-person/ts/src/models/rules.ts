import type { Declared } from '@cella/org-models'

// circle-person's rules, declared once as data (architecture.md, "Rules,
// enforced twice"): none. Its one guard, `circle_person.empowered`, is
// who may act, the authority the notary reads, over the seats, their
// mandates, the rights and what bars a seat on the day: SQL's alone, and
// its pg driver lists it so.
export const rules: readonly Declared[] = Object.freeze([])
