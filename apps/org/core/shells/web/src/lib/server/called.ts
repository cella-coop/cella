import { fieldOf, shaped, within, type FormField, type FormFields, type Schema, type Shape } from '@cella/org-db'
import type { Proof } from '@cella/org-sign'
import type { Served } from './slices.ts'

// What a write posts: each field's values in order, as text or a file, by
// the name the page gave it.
export type Fields = Map<string, (string | File)[]>

// A plural call a client posts: each item's fields and the record it is
// on, and whether it stands or falls together, where its command leaves
// that to the caller.
export interface Plural {
  items: { fields: Fields; id?: string }[]
  atomic?: boolean
}

// What a client posts to `POST /api/<feat>/<verb>`: a command, its fields
// by name, each a text or a list of texts, the item it is on, `id`, and
// which collection's form runs it, `form`, as `tasks.create`, where more
// than one does; or the proof its device signed for the run that asked,
// posted back to the same address. A plural command takes `items` in
// place of `fields` and `id`, each its fields and its record, and
// `atomic` where its command leaves it to the caller.
export type Called = { fields: Fields; id?: string; form?: string } | (Plural & { form?: string }) | { run: string; proof: Proof }

const MOST = 1 << 22

const text = (x: unknown): x is string => typeof x === 'string' && within(x, MOST)

// What `called` takes, as JSON Schema: each of its three bodies, which a
// description of one command picks from, as a command that takes one
// item at a time takes no `items`.
const said: Shape = { type: 'string', maxLength: MOST }
const valued: Shape = {
  type: 'object',
  description: 'the write’s fields by name, each a text or a list of texts',
  additionalProperties: { anyOf: [said, { type: 'array', items: said }] },
}
const bodies = {
  one: {
    type: 'object',
    properties: { fields: valued, id: { ...said, description: 'the record it is on' }, form: { ...said, description: 'the collection’s form that runs it, as tasks.create' } },
    additionalProperties: false,
  },
  plural: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        minItems: 1,
        items: { type: 'object', properties: { fields: valued, id: said }, additionalProperties: false },
      },
      atomic: { type: 'boolean', description: 'whether the items stand or fall together, where the command leaves it to its caller' },
      form: said,
    },
    required: ['items'],
    additionalProperties: false,
  },
  proof: {
    type: 'object',
    description: 'the proof its device signed for the run that asked',
    properties: { run: said, proof: { type: 'object', properties: { device: said, salt: said, nonce: said, sig: said, alg: { type: 'string', enum: ['ed25519', 'p256'], description: 'the algorithm it signed on, Ed25519 where it names none' } }, required: ['device', 'salt', 'nonce', 'sig'] } },
    required: ['run', 'proof'],
  },
} satisfies Record<string, Shape>

export const called: Schema<Called> = {
  '~standard': {
    version: 1,
    vendor: 'cella',
    validate(value) {
      const v = value as Record<string, unknown> | null
      if (!v || typeof v !== 'object' || Array.isArray(v)) {
        return { issues: [{ message: 'a command is posted as an object of its fields, or a run and its proof' }] }
      }
      if ('run' in v) {
        const p = v.proof as Record<string, unknown> | null
        if (!text(v.run) || !p || typeof p !== 'object' || !['device', 'salt', 'nonce', 'sig'].every((k) => text(p[k]))) {
          return { issues: [{ message: 'a proof names its run and carries the device, salt, nonce and sig its device signed', path: ['proof'] }] }
        }
        // A P-256 device's proof names its algorithm, which the notary checks
        // is its key's.
        const alg = text(p.alg) ? { alg: p.alg } : {}
        return { value: { run: v.run, proof: { device: p.device, salt: p.salt, nonce: p.nonce, sig: p.sig, ...alg } as Proof } }
      }
      if ('items' in v) {
        const extra = Object.keys(v).filter((k) => !['items', 'atomic', 'form'].includes(k))
        if (extra.length) {
          return { issues: extra.map((k) => ({ message: `${k} is not asked for beside items`, path: [k] })) }
        }
        if ('form' in v && !text(v.form)) {
          return { issues: [{ message: 'form is a text', path: ['form'] }] }
        }
        if ('atomic' in v && typeof v.atomic !== 'boolean') {
          return { issues: [{ message: 'atomic is true or false', path: ['atomic'] }] }
        }
        if (!Array.isArray(v.items) || !v.items.length) {
          return { issues: [{ message: 'items is a list of at least one item, each its fields and the record it is on', path: ['items'] }] }
        }
        const items: Plural['items'] = []
        for (const [place, x] of v.items.entries()) {
          const i = x as Record<string, unknown> | null
          if (!i || typeof i !== 'object' || Array.isArray(i) || Object.keys(i).some((k) => !['fields', 'id'].includes(k)) || ('id' in i && !text(i.id))) {
            return { issues: [{ message: `item ${place} is an object of its fields and the record it is on, id, a text`, path: ['items', place] }] }
          }
          const fields = read(i, ['items', place])
          if ('issues' in fields) {
            return fields
          }
          items.push({ fields: fields.value, id: i.id as string | undefined })
        }
        return { value: { items, ...('atomic' in v ? { atomic: v.atomic as boolean } : {}), form: v.form as string | undefined } }
      }
      const extra = Object.keys(v).filter((k) => !['fields', 'id', 'form'].includes(k))
      if (extra.length) {
        return { issues: extra.map((k) => ({ message: `${k} is not asked for`, path: [k] })) }
      }
      for (const k of ['id', 'form'] as const) {
        if (k in v && !text(v[k])) {
          return { issues: [{ message: `${k} is a text`, path: [k] }] }
        }
      }
      const fields = read(v, [])
      if ('issues' in fields) {
        return fields
      }
      return { value: { fields: fields.value, id: v.id as string | undefined, form: v.form as string | undefined } }
    },
    jsonSchema: shaped({ oneOf: [bodies.one, bodies.plural, bodies.proof] }),
  },
}

// What the shell takes of a body posted to the command `forms` serve
// (`commands` in `slices.ts`): a run's proof; or the form that runs it,
// the one there is, which the body may leave out, or the one it names
// among several, with its fields or, where that form's command is
// plural, its items, each fitting the fields its action declares where
// it declares them; or why it takes nothing, as its 400 says. The route
// checks a post by it, and the description says it (`openapi.ts`), which
// `cella test e2e openapi` holds to agree body by body.
export function taken(forms: readonly Served[], body: unknown): { reason: string } | { run: string; proof: Proof } | { form: Served; given: Exclude<Called, { run: string }> } {
  const checked = called['~standard'].validate(body)
  if ('issues' in checked) {
    return { reason: checked.issues.map((i) => i.message).join('; ') }
  }
  const given = checked.value
  if ('run' in given) {
    return given
  }
  const op = forms[0]!.action.op
  const named = forms.map((f) => `${f.collection}.${f.write}`)
  const form = given.form ? forms[named.indexOf(given.form)] : forms.length === 1 ? forms[0] : undefined
  if (!form) {
    return { reason: `${given.form ? `${given.form} does not serve ${op}` : `${op} is served by more than one form`}: name one as form, ${named.join(', ')}` }
  }
  if ('items' in given && !form.action.call) {
    return { reason: `${op} takes one item at a time: post its fields, not items` }
  }
  const wrong = form.action.fields && unfit(form.action.fields, op, body as Record<string, unknown>)
  if (wrong) {
    return { reason: wrong }
  }
  return { form, given }
}

// A write's fields by name, each a text or a list of texts, or what is
// wrong with them, under `path`.
function read(v: Record<string, unknown>, path: (string | number)[]): { value: Fields } | { issues: { message: string; path: (string | number)[] }[] } {
  const given = ('fields' in v ? v.fields : {}) as Record<string, unknown> | null
  if (!given || typeof given !== 'object' || Array.isArray(given)) {
    return { issues: [{ message: 'fields is an object of the write’s fields by name', path: [...path, 'fields'] }] }
  }
  const fields: Fields = new Map()
  for (const [k, x] of Object.entries(given)) {
    const values = [x].flat()
    if (!values.every(text)) {
      return { issues: [{ message: `${k} is a text or a list of texts`, path: [...path, 'fields', k] }] }
    }
    fields.set(k, values)
  }
  return { value: fields }
}


// An idempotency key a command's post may carry: 1 to 255 visible ASCII
// characters.
export const KEY = /^[\x21-\x7e]{1,255}$/

// The JSON Schema of the fields a form declares, as a command's body
// carries them (architecture/shells.md, "Rest"): each its kind, `x-cella-kind`,
// money the currency it is typed in, `x-cella-currency`,
// a list of texts an array and every other a text, a choice the values it
// takes, and none but those; a family, `<family>.*`, every field its
// name begins, by a pattern, its name as declared its `x-cella-field`; a
// file a page's form uploads, which a body posted as JSON does not
// carry, is left out, and named in its description.
export function fielded(fields: FormFields): Shape {
  const posted = Object.entries(fields).filter(([, f]) => f.kind !== 'file')
  const files = Object.entries(fields).filter(([, f]) => f.kind === 'file').map(([name]) => name)
  const required = posted.filter(([name, f]) => f.required && !family(name)).map(([name]) => name)
  const schema = (f: FormField) =>
    f.kind === 'texts'
      ? { type: 'array', items: said, 'x-cella-kind': f.kind }
      : { ...said, 'x-cella-kind': f.kind, ...(f.values ? { enum: [...f.values] } : {}), ...(f.currency ? { 'x-cella-currency': f.currency } : {}) }
  const families = posted.filter(([name]) => family(name))
  return {
    type: 'object',
    description: `the write’s fields by name, as its form declares them${files.length ? `; its form also takes the file ${files.join(', ')}, which a page uploads and a body posted as JSON does not carry` : ''}`,
    properties: Object.fromEntries(posted.filter(([name]) => !family(name)).map(([name, f]) => [name, schema(f)])),
    ...(families.length ? { patternProperties: Object.fromEntries(families.map(([name, f]) => [`^${family(name)}\\..+$`, { ...schema(f), 'x-cella-field': name }])) } : {}),
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  }
}

// The family a declared name names, `arg` of `arg.*`; none of a field's
// own name.
const family = (name: string): string | undefined => (name.endsWith('.*') ? name.slice(0, -2) : undefined)

// What is wrong with a body's fields by the form's declaration, as
// `fielded` describes them: a field it does not declare, or a file, a
// list where it takes a text or a text where it takes a list, a value
// outside a choice's, or a required field left out; each item's, where
// the body carries items. Undefined where they fit.
function unfit(fields: FormFields, op: string, body: Record<string, unknown>): string | undefined {
  const posted = Object.entries(fields).filter(([, f]) => f.kind !== 'file')
  const names = posted.map(([name]) => name).join(', ') || 'no field'
  const one = (given: Record<string, unknown>, at: string): string | undefined => {
    for (const [k, x] of Object.entries(given)) {
      const f = k.endsWith('.*') ? undefined : fieldOf(fields, k)
      if (!f || f.kind === 'file') {
        return `${at}${k} is no field ${op} takes over JSON: it takes ${names}`
      }
      if (f.kind === 'texts' ? !Array.isArray(x) : typeof x !== 'string') {
        return `${at}${k} is ${f.kind === 'texts' ? 'a list of texts' : `a text, its ${f.kind}`}`
      }
      if (f.values && !f.values.includes(x as string)) {
        return `${at}${k} is one of ${f.values.join(', ')}, not ${x}`
      }
    }
    const left = posted.filter(([name, f]) => f.required && !family(name) && !(name in given)).map(([name]) => name)
    return left.length ? `${at}${op} needs ${left.join(', ')}` : undefined
  }
  const own = (x: unknown) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {})
  if (Array.isArray(body.items)) {
    for (const [place, i] of body.items.entries()) {
      const wrong = one(own(own(i).fields), `item ${place}: `)
      if (wrong) {
        return wrong
      }
    }
    return undefined
  }
  return one(own(body.fields), '')
}
