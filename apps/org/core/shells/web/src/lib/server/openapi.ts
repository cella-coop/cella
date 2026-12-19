import { createHash } from 'node:crypto'
import { argument, shape, type FormFields, type Query, type Schema, type Shape } from '@cella/org-db'
import { called, fielded, KEY } from './called.ts'
import type { Command } from './slices.ts'

// What the shell serves over HTTP, as the slice registry mounts it
// (`served` in `slices.ts`), the schema of an item's read, whose `id` an
// item's path takes, and the power each op needs, by op, as its slice's
// SQL registers it in `cella.power`.
export interface Serving {
  collections: string[]
  queries: Map<string, Query>
  commands: Map<string, Command[]>
  item: Schema<{ id: string }>
  powers: ReadonlyMap<string, string>
}

// A command's body as JSON Schema: an object of its properties.
type Body = Shape & { properties: Record<string, Shape>; required?: string[] }

// The JSON Schema of the shapes the shell answers with, as `reply` and
// `fetched` send them (`api.ts`), each declared once here and named by
// every path that answers it.
const said = { type: 'string' }
const components: Record<string, Shape> = {
  Done: {
    type: 'object',
    description: 'what one write did: its op, its outcome, and the writes that followed it',
    properties: {
      op: said,
      state: { enum: ['settled', 'pending', 'refused', 'failed'] },
      entry: { type: 'integer' },
      verdict: { type: 'integer' },
      receipt: { type: 'integer' },
      reason: said,
      forgone: { type: 'boolean' },
      then: { type: 'array', items: { $ref: '#/components/schemas/Done' } },
      after: { type: 'array', items: { $ref: '#/components/schemas/Done' } },
      spent: { type: 'array', items: said },
    },
    required: ['op', 'state', 'then'],
  },
  Answered: {
    type: 'object',
    description: 'what a plural call did: each item that applied by its place, each refused one by its place with its reason and fix, and the entry that logged the call',
    properties: {
      applied: { type: 'array', items: { type: 'integer' } },
      refused: {
        type: 'array',
        items: { type: 'object', properties: { item: { type: 'integer' }, reason: said, fix: { type: ['string', 'null'] } }, required: ['item', 'reason', 'fix'] },
      },
      entry: { type: ['integer', 'null'] },
    },
    required: ['applied', 'refused', 'entry'],
  },
  Outcome: {
    type: 'object',
    properties: { done: { $ref: '#/components/schemas/Done' }, called: { $ref: '#/components/schemas/Answered' }, dry: { $ref: '#/components/schemas/Dry' } },
  },
  Dry: {
    type: 'object',
    description: 'what a dry run did not judge: each guard the notary registers for the op, by its function, which runs only at the submit a dry run never reaches',
    properties: { unjudged: { type: 'array', items: said } },
    required: ['unjudged'],
  },
  Sign: {
    type: 'object',
    description: 'what the device signs, posted back as the run’s proof',
    properties: {
      sign: {
        type: 'object',
        properties: { run: said, op: said, request: {}, scope: said, actor: said, device: said },
        required: ['run', 'op', 'request', 'scope', 'actor', 'device'],
      },
    },
    required: ['sign'],
  },
  Reason: { type: 'object', properties: { reason: said }, required: ['reason'] },
}

const json = (schema: Shape, description: string) => ({ description, content: { 'application/json': { schema } } })
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })
const reason = (description: string) => json(ref('Reason'), description)
const outcome = (description: string) => json(ref('Outcome'), description)

// A read's answers beside its 200: what its argument's schema refuses,
// no session, and what is not there or not the reader's.
const read = {
  '400': reason('the argument its schema refuses, each issue named'),
  '401': { description: 'no session: sign in first' },
  '404': reason('nothing of that name, or not the reader’s'),
}

// An operation's id, a plain name from the words that address it.
const id = (...words: string[]) => words.join('_').replace(/[^A-Za-z0-9_]/g, '_')

// A command's body, one item's or several's, its fields those `fields`
// declares, required where any is; a form that declares none keeps the
// body's map of texts by name.
function fill(body: Body, fields: FormFields | undefined): Body {
  if (!fields) {
    return body
  }
  const own = fielded(fields)
  const needed = Object.values(fields).some((f) => f.required && f.kind !== 'file')
  const holding = <B extends Body>(b: B): B => ({ ...b, properties: { ...b.properties, fields: own }, ...(needed ? { required: [...(b.required ?? []), 'fields'] } : {}) })
  if (!body.properties.items) {
    return holding(body)
  }
  const items = body.properties.items as Shape & { items: Body }
  return { ...body, properties: { ...body.properties, items: { ...items, items: holding(items.items) } } }
}

// The OpenAPI 3.1 document of every call `s` serves, each parameter and
// body the JSON Schema its call's Standard Schema declares (`shape`), so
// no shape is written twice; its version a fingerprint of its paths and
// shapes, so a call's shape changing changes it; and each command's
// power, `x-cella-power`, where its op registers one, so a client shows a
// command only to a person who holds it. `cookie` is the session's, which
// every path is read or posted under.
export function openapi(s: Serving, cookie: string) {
  const paths: Record<string, Record<string, unknown>> = {}
  const at = (path: string) => (paths[path] ??= {})
  const identity = (shape(s.item) as { properties: Record<string, Shape> }).properties.id
  for (const name of [...s.collections].sort()) {
    at(`/api/${name}`).get = {
      operationId: id('list', name),
      summary: `${name}: its rows a page at a time, with its counts, its values and its about`,
      description: 'The query string is what the collection’s page address takes: its view, its filter and its page.',
      responses: { '200': json({ type: 'object' }, `${name}’s rows`), ...read },
    }
    at(`/api/${name}/{id}`).get = {
      operationId: id('read', name),
      summary: `one of ${name}, with each extension’s data on it`,
      parameters: [{ name: 'id', in: 'path', required: true, schema: identity }],
      responses: { '200': json({ type: 'object' }, 'the item'), ...read },
    }
  }
  for (const [path, q] of [...s.queries].sort(([a], [b]) => a.localeCompare(b))) {
    const arg = shape(argument(q)) as { properties: Record<string, Shape>; required: string[] }
    at(`/api/${path}`).get = {
      operationId: id('ask', path),
      summary: `the query ${path}${q.published ? ', published in its slice’s analytical contract' : ''}`,
      parameters: Object.entries(arg.properties).map(([name, schema]) => ({ name, in: 'query', required: arg.required.includes(name), schema })),
      responses: {
        '200': json({ type: 'array', items: { type: 'object', properties: Object.fromEntries(q.columns.map((c) => [c, {}])), required: [...q.columns] } }, 'its rows, in its order'),
        ...read,
      },
    }
  }
  // A command's body, from `called`'s own, narrowed as `taken` narrows
  // it: its one item, its items where the form that runs it is plural, or
  // a run's proof, its form one of those that run it, named where there
  // are several. Its fields are those its form's action declares, each by
  // its kind (`fielded`), the forms declaring alike described together and
  // each other apart; a form whose slice declares none yet takes a map of
  // texts by name, which its reader reads in code.
  const [single, many, proof] = (shape(called) as { oneOf: [Body, Body, Shape] }).oneOf
  const schemas = { ...components, Proof: proof }
  for (const [path, forms] of [...s.commands].sort(([a], [b]) => a.localeCompare(b))) {
    const op = forms[0]!.action.op
    const power = s.powers.get(op)
    const named = forms.map((f) => `${f.collection}.${f.write}`)
    const formed = (body: Body, names: string[]): Body => ({
      ...body,
      properties: { ...body.properties, form: { type: 'string', enum: names, description: 'the form that runs it' } },
      ...(forms.length > 1 ? { required: [...(body.required ?? []), 'form'] } : {}),
    })
    const alike = new Map<string, Command[]>()
    for (const f of forms) {
      const key = JSON.stringify(f.action.fields ?? null)
      alike.set(key, [...(alike.get(key) ?? []), f])
    }
    const bodies = [...alike.values()].flatMap((group) => {
      const fields = group[0]!.action.fields
      const names = group.map((f) => `${f.collection}.${f.write}`)
      const plural = group.filter((f) => f.action.call).map((f) => `${f.collection}.${f.write}`)
      return [formed(fill(single, fields), names), ...(plural.length ? [formed(fill(many, fields), plural)] : [])]
    })
    const declared = forms.every((f) => f.action.fields)
    const fields = alike.size > 1 ? 'each form its own' : Object.keys(forms[0]!.action.fields ?? {}).join(', ')
    at(`/api/${path}`).post = {
      operationId: id('post', path),
      summary: `the command ${op}`,
      ...(power ? { 'x-cella-power': power } : {}),
      description: `Run as the session’s person, signed by their device: answered with what to sign, 202, until the proof posted back settles it.${power ? ` It needs the power ${power}, its x-cella-power, which a mandate or a right grants its person over the record’s circle.` : ' Its op registers no power, so it names none: what allows it is its guards’.'}${forms.length > 1 ? ` More than one form runs it, so the post names one as form: ${named.join(', ')}.` : ''}${declared ? (fields ? ` Its fields are those its form declares, each by its kind, x-cella-kind: ${fields}; one it does not declare is a 400.` : ' Its form declares no field, its record its id; a field it names is a 400.') : ' Its fields are those its form reads, by the names the form gives them; its slice declares none yet, so this document names none.'} A value its form cannot read is a 400 naming it, before anything is signed; what the command refuses of what it read is its 422.`,
      parameters: [
        { name: 'dry', in: 'query', required: false, schema: { type: 'string' }, description: 'a dry run: decides as the real call would and answers at once with its outcome and dry, signing nothing and logging nothing; it takes no proof, and its key is not read' },
        { name: 'Idempotency-Key', in: 'header', required: false, schema: { type: 'string', pattern: KEY.source }, description: 'runs the command once for its person however often it is posted' },
      ],
      requestBody: { required: true, content: { 'application/json': { schema: { oneOf: [...bodies, ref('Proof')] } } } },
      responses: {
        '200': outcome('settled, or a plural call of which any item applied'),
        '202': json({ oneOf: [ref('Sign'), ref('Outcome')] }, 'what to sign, or taken and pending'),
        '400': outcome('a body the shell does not take: one its schema refuses, a form not named or not its own, items where it takes one at a time, or a field its form does not declare; or a value its form cannot read'),
        '401': outcome('no session: sign in first'),
        '404': outcome('no command served at this path'),
        '415': outcome('a body not posted as application/json'),
        '422': outcome('refused, each refused item by its place with its reason and fix where it is plural; or its key posted with another body'),
      },
    }
  }
  const version = createHash('sha256').update(JSON.stringify({ paths, schemas })).digest('hex').slice(0, 12)
  return {
    openapi: '3.1.1',
    info: { title: 'Cella', version, description: 'Every call this scope serves, as the session’s person. Public contracts only expand, so the version is a fingerprint, never a number.' },
    paths,
    components: { schemas, securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: cookie } } },
    security: [{ session: [] }],
  }
}
