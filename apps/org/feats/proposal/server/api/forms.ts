import type { Form } from '@cella/org-db'
import type { AddAuthor, Draft, Revise } from '../../shared/models/proposal.ts'

// What the shell's forms send, read into the handlers' inputs.

// A new proposal: its title, the circle it belongs to, and the circle
// that authors it jointly, if any.
export function draft(form: Form): Draft {
  const title = form.get('title').trim()
  if (!title) {
    throw new Error('a proposal needs a title')
  }
  return { title, circle: form.get('circle') || undefined, joint: form.get('joint') || undefined }
}

// A revision, with what changed in its authors' words, which may be
// left empty.
export const revise = (form: Form, proposal: string): Revise => ({ proposal, note: form.get('note').trim() })

// Another author, by their address, as the drawer's picker sends it.
export function add(form: Form, proposal: string): AddAuthor {
  const person = form.get('person')
  if (!person) {
    throw new Error('choose a person to add as an author')
  }
  return { proposal, person }
}
