// The description of every call over HTTP, end to end on a seeded
// Lanterne through the built shell: Thomas reads `GET /api/openapi.json`,
// an OpenAPI 3.1 document holding to its structure, and finds in it every
// collection and its item, every query and every command the slice
// registry serves, each query's parameters its columns and each command's
// body taking items only where its command is plural; with no session it
// is a 401, as every path under `/api/` is. Each command names the power
// its op registers in `cella.power` as its `x-cella-power`, and Thomas
// and Inès read their own powers at `GET /api/membership/powers`, the
// rows their Powers tab lists. The same calls describe alike, and a
// query's argument or a command's power changing changes the description
// and its version. For every served command, a body its description takes is one
// the shell takes (`taken`), by exactly one alternative, and one it
// refuses the shell refuses; a value a command's form cannot read is a
// 400 before anything is signed. A command whose form declares its fields
// is described by them, each by its kind, and a field it does not declare
// is a 400 too, as expense's capture shows. It reads every slice's calls, so every
// slice's diff reaches it. A character is a code point to both, as JSON
// Schema counts it: an emoji is one.
// Run by `cella test e2e openapi`.
// covers: all

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { argument, texts } from '@cella/org-db'
import { openapi } from '../src/lib/server/openapi.ts'
import { served } from '../src/lib/server/slices.ts'
import { taken } from '../src/lib/server/called.ts'
import { seats } from '@cella/org-membership/api'
import { reader } from './lanterne.ts'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)

const thomas = 'thomas@lanterne.example'

before(async () => {
  await su.connect()
  await shell.start('2026-10-24')
})

after(async () => {
  await shell.stop()
  await su.end()
})

// What the description says of one path's operations.
type Op = { operationId: string; parameters?: { name: string; in: string; required?: boolean; schema?: Record<string, unknown> }[]; requestBody?: { content: Record<string, { schema: { oneOf: unknown[] } }> }; responses: Record<string, unknown> }
type Described = { openapi: string; info: { title: string; version: string }; paths: Record<string, Record<string, Op>>; components: { schemas: Record<string, unknown> } }

test('Thomas finds every call the shell serves described at GET /api/openapi.json, as OpenAPI 3.1, each query’s parameters its columns and each command’s body plural where it is; with no session, a 401', async () => {
  const doc = (await shell.json('/api/openapi.json', thomas)) as Described
  const serving = served()
  assert.match(doc.openapi, /^3\.1\.\d+$/)
  assert.ok(doc.info.title && /^[0-9a-f]{12}$/.test(doc.info.version), 'a title, and a fingerprint for a version')
  // OpenAPI 3.1's structure: each path absolute, each of its templates a
  // required path parameter, each operation an id of its own and its
  // answers, and every reference resolved.
  const ids = new Set<string>()
  for (const [path, item] of Object.entries(doc.paths)) {
    assert.ok(path.startsWith('/api/'), path)
    for (const [method, op] of Object.entries(item)) {
      assert.ok(['get', 'post'].includes(method), `${path}: ${method}`)
      for (const [, name] of path.matchAll(/\{([^}]+)\}/g)) {
        assert.ok(op.parameters?.some((p) => p.in === 'path' && p.name === name && p.required), `${path} declares ${name}`)
      }
      assert.ok(!ids.has(op.operationId), `${op.operationId} is one operation’s`)
      ids.add(op.operationId)
      assert.ok(Object.keys(op.responses).length, `${method} ${path} answers`)
    }
  }
  for (const [, name] of JSON.stringify(doc).matchAll(/"\$ref":"#\/components\/schemas\/([^"]+)"/g)) {
    assert.ok(doc.components.schemas[name], `${name} is declared`)
  }
  for (const name of serving.collections) {
    assert.ok(doc.paths[`/api/${name}`]?.get && doc.paths[`/api/${name}/{id}`]?.get, `${name} and its item are described`)
  }
  assert.ok(serving.queries.size, 'some slice serves a query')
  for (const [path, q] of serving.queries) {
    const op = doc.paths[`/api/${path}`]?.get
    assert.ok(op, `the query ${path} is described`)
    assert.deepEqual(op.parameters?.map((p) => [p.name, p.in, p.required]), q.by.map((c) => [c, 'query', true]), `${path}’s parameters are its columns`)
  }
  assert.ok(serving.commands.size, 'some command is served')
  for (const [path, forms] of serving.commands) {
    const op = doc.paths[`/api/${path}`]?.post
    assert.ok(op, `the command ${path} is described`)
    const bodies = op.requestBody?.content['application/json']?.schema.oneOf ?? []
    const alike = new Map<string, boolean>()
    for (const f of forms) {
      const key = JSON.stringify(f.action.fields ?? null)
      alike.set(key, (alike.get(key) ?? false) || !!f.action.call)
    }
    const expected = [...alike.values()].reduce((n, plural) => n + (plural ? 2 : 1), 1)
    assert.equal(bodies.length, expected, `${path} takes items only where it is plural, one body for each declaration its forms differ by`)
  }
  assert.equal(doc.paths['/api/expense/submit']?.post?.requestBody?.content['application/json']?.schema.oneOf.length, 3, 'an expense’s submit is plural')
  assert.equal(doc.paths['/api/membership/apply']?.post?.requestBody?.content['application/json']?.schema.oneOf.length, 2, 'a membership’s apply takes one at a time')
  const res = await fetch(`${shell.base}/api/openapi.json`, { headers: { accept: 'application/json' } })
  assert.equal(res.status, 401, 'read signed in, as every path under /api/')
})

test('every served command names the power its op registers in cella.power, as x-cella-power, and one registering none names none', async () => {
  const doc = (await shell.json('/api/openapi.json', thomas)) as Described
  const registered = new Map((await su.query<{ op: string; power: string }>('SELECT op, power FROM cella.power')).rows.map((r) => [r.op, r.power]))
  let named = 0
  for (const [path, forms] of served().commands) {
    const op = doc.paths[`/api/${path}`]!.post as Op & { 'x-cella-power'?: string }
    assert.equal(op['x-cella-power'], registered.get(forms[0]!.action.op), `${path} names ${forms[0]!.action.op}’s power`)
    named += op['x-cella-power'] ? 1 : 0
  }
  assert.ok(named, 'some served command names its power')
  assert.ok((doc.paths['/api/expense/submit']!.post as Op & { 'x-cella-power'?: string })['x-cella-power'], 'an expense’s submit names its power')
})

test('Thomas reads his own powers at GET /api/membership/powers, the rows his Powers tab lists, and Inès hers', async () => {
  const app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  try {
    for (const person of [thomas, 'ines@lanterne.example']) {
      const answered = (await shell.json('/api/membership/powers', person)) as { id: string; power: string; mandate: string | null; right_kind: string | null }[]
      const listed = await seats.powers(reader(app, person), person)
      assert.ok(listed.length, `${person} holds some power`)
      const key = (r: { id: string; power: string; mandate: string | null }, right: string | null) => `${r.id} ${r.power} ${r.mandate} ${right}`
      assert.deepEqual(answered.map((r) => key(r, r.right_kind)).sort(), listed.map((r) => key(r, r.right)).sort(), `${person}’s query lists what their tab does`)
    }
  } finally {
    await app.end()
  }
})

test('a query’s argument changing changes the description and its version, and a command’s power changing does too; what is served alike describes alike', async () => {
  const serving = { ...served(), item: texts(['name', 'id', 'search']), powers: new Map<string, string>() }
  const [path, q] = [...serving.queries][0]!
  const [, forms] = [...serving.commands][0]!
  const powered = openapi({ ...serving, powers: new Map([[forms[0]!.action.op, 'test-power']]) }, 'cella-session')
  assert.notEqual(powered.info.version, openapi(serving, 'cella-session').info.version, 'a command’s power is in its version')
  const was = openapi(serving, 'cella-session')
  assert.deepEqual(openapi(serving, 'cella-session'), was, 'the same calls, the same description')
  const queries = new Map(serving.queries).set(path, { ...q, by: [...q.by, 'circle'] })
  const now = openapi({ ...serving, queries }, 'cella-session')
  assert.notEqual(now.info.version, was.info.version)
  const named = (d: typeof was) => ((d.paths[`/api/${path}`]!.get as Op).parameters ?? []).map((p) => p.name)
  assert.deepEqual(named(now), [...named(was), 'circle'])
})

// Whether `value` fits the JSON Schema `schema`, as draft 2020-12 has it,
// for the words the description uses of a command's body, its references
// read from `root`; a word it does not know fails the test, so no shape
// passes unread.
function fits(schema: Record<string, unknown>, value: unknown, root: Described): boolean {
  const known = ['type', 'properties', 'patternProperties', 'required', 'additionalProperties', 'anyOf', 'oneOf', 'items', 'minItems', 'maxLength', 'enum', '$ref', 'description', 'x-cella-kind', 'x-cella-currency', 'x-cella-field']
  const unknown = Object.keys(schema).filter((k) => !known.includes(k))
  assert.deepEqual(unknown, [], 'the description uses only the words this test reads')
  const s = schema as {
    type?: string
    properties?: Record<string, Record<string, unknown>>
    patternProperties?: Record<string, Record<string, unknown>>
    required?: string[]
    additionalProperties?: false | Record<string, unknown>
    anyOf?: Record<string, unknown>[]
    oneOf?: Record<string, unknown>[]
    items?: Record<string, unknown>
    minItems?: number
    maxLength?: number
    enum?: unknown[]
    $ref?: string
  }
  if (s.$ref) {
    return fits(root.components.schemas[s.$ref.replace('#/components/schemas/', '')] as Record<string, unknown>, value, root)
  }
  const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
  const typed = { object: object(value), array: Array.isArray(value), string: typeof value === 'string', boolean: typeof value === 'boolean', integer: Number.isInteger(value) }
  if (s.type && !typed[s.type as keyof typeof typed]) {
    return false
  }
  if (s.enum && !s.enum.includes(value)) {
    return false
  }
  if (typeof value === 'string' && s.maxLength !== undefined && value.length > s.maxLength && [...value].length > s.maxLength) {
    return false
  }
  if (Array.isArray(value) && ((s.minItems !== undefined && value.length < s.minItems) || (s.items && !value.every((x) => fits(s.items!, x, root))))) {
    return false
  }
  if (object(value)) {
    if ((s.required ?? []).some((k) => !(k in value))) {
      return false
    }
    for (const [k, x] of Object.entries(value)) {
      const own = s.properties?.[k] ?? Object.entries(s.patternProperties ?? {}).find(([p]) => new RegExp(p, 'u').test(k))?.[1]
      if (own ? !fits(own, x, root) : s.additionalProperties === false ? true : s.additionalProperties && !fits(s.additionalProperties, x, root)) {
        return false
      }
    }
  }
  if (s.anyOf && !s.anyOf.some((x) => fits(x, value, root))) {
    return false
  }
  if (s.oneOf && s.oneOf.filter((x) => fits(x, value, root)).length !== 1) {
    return false
  }
  return true
}

// Bodies a client might post to a command its forms, `named`, run: each
// part well made, missing, of the wrong type or not asked for.
function bodies(named: string[]): unknown[] {
  const proof = { device: 'd', salt: 's', nonce: 'n', sig: 'g' }
  return [
    null,
    [],
    'a task',
    7,
    {},
    { fields: {} },
    { fields: { title: 'x', tags: ['a', 'b'] } },
    { fields: { title: 7 } },
    { fields: { tags: [['a']] } },
    { fields: { title: 'x'.repeat((1 << 22) + 1) } },
    { fields: null },
    { fields: [] },
    { fields: 'x' },
    { id: 'r' },
    { id: 7 },
    { fields: { title: 'x' }, id: 'r' },
    { other: 1 },
    { fields: {}, other: 1 },
    { form: 'nowhere.none' },
    { form: 7, fields: {} },
    { items: [{ id: 'a' }] },
    { items: [{ id: 'a' }], atomic: 'yes' },
    { items: [{ x: 1 }] },
    { items: [{ fields: null }] },
    { items: [{ id: 'a' }], fields: {} },
    { items: 'a' },
    { items: [7] },
    { run: 'r', proof },
    { run: 'r', proof: { ...proof, sig: 7 } },
    { run: 'r' },
    { run: 7, proof },
    { run: 'r', proof, fields: {} },
    { fields: { day: '2026-12-19', label: 'Train', category: '6251', net: '12,50' } },
    { fields: { day: '2026-12-19', label: 'Train', category: '6251', net: '12,50', vat: '2', receipt: 'scan' } },
    { fields: { day: '2026-12-19', label: 'Train', category: 'none', net: '1' } },
    { fields: { day: '2026-12-19', label: 'Train', category: '6251' } },
    { fields: { day: ['2026-12-19'], label: 'Train', category: '6251', net: '1' } },
    { fields: { snapshot: 's', contributor: ['a'] } },
    { fields: { snapshot: 's', contributor: 'a' } },
    { fields: { file: 'x' } },
    ...named.flatMap((form) => [
      { form, fields: { title: 'x' } },
      { form, id: 'r' },
      { form },
      { form, items: [{ id: 'a' }] },
      { form, items: [{ fields: { title: 'x' }, id: 'a' }], atomic: true },
      { form, items: [{ id: 'a' }], atomic: false, id: 'r' },
      { form, items: [] },
      { form, items: [{ id: 'a', fields: { day: '2026-12-19', label: 'Train', category: '6251', net: '1' } }] },
      { form, items: [{ id: 'a', fields: { snapshot: 's' } }, { id: 'b', fields: { snapshot: 's', note: 'x' } }] },
    ]),
  ]
}

test('for every served command, a body its description takes is one the shell takes, by exactly one alternative, and one it refuses the shell refuses: the empty object, a form not its own, items where it takes one at a time', async () => {
  const doc = (await shell.json('/api/openapi.json', thomas)) as Described
  const serving = served()
  let checked = 0
  for (const [path, forms] of serving.commands) {
    const body = doc.paths[`/api/${path}`]!.post!.requestBody!.content['application/json']!.schema
    for (const sent of bodies(forms.map((f) => `${f.collection}.${f.write}`))) {
      const took = taken(forms, sent)
      const matched = body.oneOf.filter((x) => fits(x as Record<string, unknown>, sent, doc)).length
      assert.ok(matched <= 1, `${path}: ${JSON.stringify(sent).slice(0, 80)} matches one alternative at most`)
      assert.equal(matched === 1, !('reason' in took), `${path}: ${JSON.stringify(sent).slice(0, 80)} is ${'reason' in took ? `refused by the shell (${took.reason})` : 'taken by the shell'} and must be by its description too`)
      checked++
    }
  }
  assert.ok(checked > serving.commands.size * 30, `${checked} bodies checked`)
  const create = doc.paths['/api/task/create']!.post!.requestBody!.content['application/json']!.schema
  const submit = doc.paths['/api/expense/submit']!.post!.requestBody!.content['application/json']!.schema
  assert.notDeepEqual(create, submit, 'a task’s create and an expense’s submit are described each by its own forms')
  assert.equal(fits(create as unknown as Record<string, unknown>, {}, doc), false, 'a task’s create, run by more than one form, takes no empty object')
  assert.equal(fits(doc.paths['/api/membership/apply']!.post!.requestBody!.content['application/json']!.schema as unknown as Record<string, unknown>, { items: [{ id: 'a' }] }, doc), false, 'a membership’s apply takes no items')
})

test('a value a command’s form cannot read is refused 400 naming it, before anything is signed', async () => {
  const forms = served().commands.get('task/move')!
  const [task] = (await su.query<{ id: string }>(`SELECT id FROM task.task ORDER BY id LIMIT 1`)).rows
  const sent = await shell.posted('task', 'move', { form: `${forms[0]!.collection}.${forms[0]!.write}`, id: task!.id, fields: { status: 'flying' } }, thomas)
  assert.equal(sent.status, 400, JSON.stringify(sent))
  assert.equal(sent.sign, undefined, 'nothing to sign')
  assert.match(sent.done?.reason ?? '', /a task moves to/)
})

test('a character is a code point, as the description’s maxLength counts it: an emoji is one, so every query’s argument and a command’s field the description takes the shell takes, and one past it neither', async () => {
  const doc = (await shell.json('/api/openapi.json', thomas)) as Described
  let checked = 0
  for (const [path, q] of served().queries) {
    for (const p of doc.paths[`/api/${path}`]!.get!.parameters ?? []) {
      const most = p.schema!.maxLength as number
      for (const [text, fit] of [
        ['x'.repeat(most - 100) + '😀'.repeat(100), true],
        ['x'.repeat(most - 96) + '😀'.repeat(97), false],
      ] as const) {
        const arg = Object.fromEntries(q.by.map((c) => [c, c === p.name ? text : 'x']))
        assert.equal(fits(p.schema!, text, doc), fit, `${path}’s ${p.name}: ${text.length} UTF-16 units, described`)
        assert.equal('value' in argument(q)['~standard'].validate(arg), fit, `${path}’s ${p.name}: ${text.length} UTF-16 units, taken`)
        checked++
      }
    }
  }
  assert.ok(checked > 0, 'some query takes an argument')
  const forms = served().commands.get('task/create')!
  const schema = doc.paths['/api/task/create']!.post!.requestBody!.content['application/json']!.schema as unknown as Record<string, unknown>
  for (const [title, fit] of [
    ['😀'.repeat(1 << 22), true],
    ['😀'.repeat((1 << 22) + 1), false],
  ] as const) {
    const sent = { form: `${forms[0]!.collection}.${forms[0]!.write}`, fields: { title } }
    assert.equal(fits(schema, sent, doc), fit, `${title.length} UTF-16 units of a field, described`)
    assert.equal(!('reason' in taken(forms, sent)), fit, `${title.length} UTF-16 units of a field, taken`)
  }
})

test('a command whose form declares its fields is described by them, each by its kind, x-cella-kind, a choice by its values; a field it does not declare is a 400 before anything is signed', async () => {
  const doc = (await shell.json('/api/openapi.json', thomas)) as Described
  const op = doc.paths['/api/expense/capture']!.post!
  type Fields = { properties: Record<string, { 'x-cella-kind': string; enum?: string[] }>; required: string[]; additionalProperties: false }
  const fields = (op.requestBody!.content['application/json']!.schema.oneOf[0] as { properties: { fields: Fields } }).properties.fields
  const kinds = Object.fromEntries(Object.entries(fields.properties).map(([name, f]) => [name, f['x-cella-kind']]))
  assert.deepEqual(kinds, { day: 'date', label: 'text', category: 'text', net: 'money', vat: 'money', receipt: 'text' }, 'capture’s fields by their kinds; a file is left out of a JSON body')
  assert.deepEqual([...fields.required].sort(), ['category', 'day', 'label', 'net'])
  assert.equal(fields.additionalProperties, false)
  assert.equal(fields.properties.category!.enum, undefined, 'expense’s categories are its jurisdiction’s data, which only the database knows and its handler refuses outside')
  const bill = doc.paths['/api/bill/record']!.post!
  const billed = (bill.requestBody!.content['application/json']!.schema.oneOf[0] as { properties: { fields: Fields } }).properties.fields
  assert.ok(billed.properties.category!.enum?.includes('606'), 'a choice by its values')
  assert.match((op as Op & { description: string }).description, /Its fields are those its form declares, each by its kind, x-cella-kind: day, label, category, net, vat, receipt/)
  const before = (await su.query<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).rows[0]!.n
  const sent = await shell.posted('expense', 'capture', { fields: { day: '2026-10-24', label: 'Train', category: '6251', net: '12', note: 'late' } }, thomas)
  assert.equal(sent.status, 400, JSON.stringify(sent))
  assert.equal(sent.sign, undefined, 'nothing to sign')
  assert.match(sent.done?.reason ?? '', /note is no field expense:expense:capture takes over JSON: it takes day, label, category, net, vat, receipt/)
  assert.equal((await su.query<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).rows[0]!.n, before, 'no entry')
})
