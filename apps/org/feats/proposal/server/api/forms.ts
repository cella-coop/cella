import type { Form, FormFields } from '@cella/org-db'
import type { AddAuthor, Draft, Revise } from '../../shared/models/proposal.ts'

// What the shell's forms send, read into the handlers' inputs, each
// reader's fields declared beside it.

// A new proposal: its title, the circle it belongs to, and the circle
// that authors it jointly, if any.
export const drafted = { title: { kind: 'text', required: true }, circle: { kind: 'text' }, joint: { kind: 'text' } } as const satisfies FormFields

export function draft(form: Form): Draft {
  const title = form.get('title').trim()
  if (!title) {
    throw new Error('a proposal needs a title')
  }
  return { title, circle: form.get('circle') || undefined, joint: form.get('joint') || undefined }
}

// A revision, with what changed in its authors' words, which may be
// left empty.
export const revised = { note: { kind: 'text' } } as const satisfies FormFields

export const revise = (form: Form, proposal: string): Revise => ({ proposal, note: form.get('note').trim() })

// Another author, by their address, as the drawer's picker sends it.
export const added = { person: { kind: 'text', required: true } } as const satisfies FormFields

export function add(form: Form, proposal: string): AddAuthor {
  const person = form.get('person')
  if (!person) {
    throw new Error('choose a person to add as an author')
  }
  return { proposal, person }
}

// Publishing and withdrawing read no field: their record is the
// proposal.
export const recorded = {} as const satisfies FormFields
