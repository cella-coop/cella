import { rule } from '@cella/org-models'

// Contact's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guard in `server/drivers/pg/003-personal.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike. A guard judges a
// write as it leaves the contact, so a rule reads that and the payload.
// Each rule refuses in the words its guard says, its reason and its fix.

// What contact's guard judges: the contact the payload names, as it
// names it and as it is, every field of it null where there is none,
// and the subjects of the erasures the payload carries. What each
// erased is JSON its guard compares as `jsonb`, which the builder has
// no term for: those rules are SQL's.
export interface Erasing {
  named: string | null
  id: string | null
  kind: 'company' | 'person' | null
  // The address of its core person, where it is one.
  person: string | null
  subject: string | null
  details: string | null
}

const erase = 'contact:contact:erase'

// The contact is there; a write or a body's save of a contact not there,
// or one its reader cannot read, is refused in the same words before its
// payload is built.
export const known = rule<Erasing>({
  on: erase,
  when: (s) => s.id.exists(),
  refuse: { reason: 'no contact {named}', fix: 'Name a contact the coop holds.' },
})

// In the order its guard tries them: the first that refuses says why. A
// rule names a contact by its id only where it is a company's: a
// person's id may spell their name.
export const rules = [
  known,
  rule<Erasing>({
    on: erase,
    when: (s) => s.kind.eq('person'),
    refuse: { reason: '{id} is a company, and its data is not personal', fix: 'Erase a person\'s contact data alone.' },
  }),
  rule<Erasing>({
    on: erase,
    when: (s) => s.subject.eq(s.id),
    refuse: { reason: 'the erasure is not of the contact\'s data', fix: 'Erase the contact\'s own contact data.' },
  }),
  // What it erased is `["contact"]`, as jsonb.
  rule({
    on: erase,
    sqlOnly: 'compares jsonb, which the builder has no term for: one JSON has many texts',
    refuse: { reason: 'the erasure is not of the contact\'s data', fix: 'Erase the contact\'s own contact data.' },
  }),
  rule<Erasing>({
    on: erase,
    when: (s) => s.details.eq(s.person),
    refuse: { reason: 'the erasure is not of its core person\'s contact details', fix: 'Erase its core person\'s contact details with it.' },
  }),
  // What it forgot is `["contact"]`, as jsonb.
  rule({
    on: erase,
    sqlOnly: 'compares jsonb, which the builder has no term for: one JSON has many texts',
    refuse: { reason: 'the erasure is not of its core person\'s contact details', fix: 'Erase its core person\'s contact details with it.' },
  }),
]
