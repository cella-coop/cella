import type { Cookies } from '@sveltejs/kit'
import { Unfit, type Db, type Schema } from '@cella/org-db'
import type { Proof } from '@cella/org-sign'
import { Missing, type Reader } from './calls.ts'
import { using } from './db.ts'
import type { Answer, Fields, Plural } from './write.ts'

// What a client posts to `POST /api/<feat>/<verb>`: a command, its fields
// by name, each a text or a list of texts, the item it is on, `id`, and
// which collection's form runs it, `form`, as `tasks.create`, where more
// than one does; or the proof its device signed for the run that asked,
// posted back to the same address. A plural command takes `items` in
// place of `fields` and `id`, each its fields and its record, and
// `atomic` where its command leaves it to the caller.
export type Called = { fields: Fields; id?: string; form?: string } | (Plural & { form?: string }) | { run: string; proof: Proof }

const MOST = 1 << 22

const text = (x: unknown): x is string => typeof x === 'string' && x.length <= MOST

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
        return { value: { run: v.run, proof: { device: p.device, salt: p.salt, nonce: p.nonce, sig: p.sig } as Proof } }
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
  },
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

// A JSON value as one text, each object's keys in order, so two bodies
// that differ only in how their keys were ordered are the same text.
export const plain = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(plain).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${plain((v as Record<string, unknown>)[k])}`)
          .join(',')}}`
      : JSON.stringify(v)

// An answer as the endpoint sends it: what to sign, 202, or the outcome
// with its status, a Pending 202 as it is taken and not yet decided, and
// a plural call's `called` beside it.
export function reply(a: Answer): Response {
  if ('sign' in a) {
    return Response.json({ sign: a.sign }, { status: 202 })
  }
  return Response.json({ done: a.done, ...(a.called ? { called: a.called } : {}) }, { status: a.done?.state === 'pending' ? 202 : a.status })
}

// A query over HTTP, for a client with no page: its argument validated by
// the query's own schema, a 400 naming what is wrong, then run as the
// session's person through `using`, as a page's read is, so the row-level
// policies decide what it reads; what is missing or not the reader's is a
// 404, as on a page, and an argument a slice's query refuses as it runs,
// its own schema's, a 400. The answer is the query's, as JSON.
export async function fetched<A>(
  call: { schema: Schema<A>; run(db: Db, arg: A, who: Reader): Promise<unknown> },
  arg: unknown,
  locals: App.Locals,
  cookies: Cookies,
): Promise<Response> {
  const checked = call.schema['~standard'].validate(arg)
  if ('issues' in checked) {
    return Response.json({ reason: checked.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }
  try {
    const read = await using(locals.actor, (db) => call.run(db, checked.value, { actor: locals.actor, session: locals.session, cookies }))
    return Response.json(read)
  } catch (e) {
    if (e instanceof Missing) {
      return Response.json({ reason: e.message }, { status: 404 })
    }
    if (e instanceof Unfit) {
      return Response.json({ reason: e.message }, { status: 400 })
    }
    throw e
  }
}
