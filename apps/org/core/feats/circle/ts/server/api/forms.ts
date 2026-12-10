import type { Form } from '@cella/org-db'
import type { Icon, Saving } from '../../shared/models/circle.ts'

// What the shell's forms send, read into the handlers' inputs.

// A picker's own icon, or none: its "none" choice sends an empty string.
export const icon = (form: Form, circle: string): Icon => ({ circle, icon: form.get('icon') || null })

// A view saved to a circle: the collection it is of, its name, its spec
// as the address holds it, one JSON object, and whether it is published.
// A spec that is no JSON object is null, never an empty one: the write
// saves nothing and `circle.viewed` refuses it.
export const view = (form: Form, circle: string): Saving => {
  let spec: unknown
  try {
    spec = JSON.parse(String(form.get('spec') ?? ''))
  } catch {
    spec = null
  }
  return {
    circle,
    collection: String(form.get('collection') ?? ''),
    name: String(form.get('name') ?? '').trim(),
    spec: typeof spec === 'object' && spec !== null && !Array.isArray(spec) ? (spec as Record<string, unknown>) : null,
    published: form.get('published') === 'true',
  }
}
