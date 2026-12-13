import type { Declared } from '@cella/org-models'

// circle-person's rules, declared once as data (architecture.md, "Rules,
// enforced twice"): none. Its guards, `circle_person.empowered` and
// `circle_person.hosted`, are who may act, the authority the notary
// reads, over the seats, their mandates, the rights and what bars a seat
// on the day: SQL's alone, and its pg driver lists them so.
export const rules: readonly Declared[] = Object.freeze([])
