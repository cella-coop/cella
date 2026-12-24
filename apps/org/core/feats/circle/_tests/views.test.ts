// A circle's view saved through its form, on a database holding only the
// app's core: a spec its form sends that is no JSON object, unparseable,
// a list or a string, is refused by circle's rule as its handler judges
// it, the reason and fix `circle.viewed` gives too, never saved as an
// empty spec nor failing on the table's check, and leaves no view; one
// that is an object is saved as it was sent, a call of several saving
// each its guard lets stand. Run by `cella test slice circle`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Deps, Form } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { saveView } from '../server/api/index.ts'
import * as forms from '../server/api/forms.ts'

const db = new pg.Client()
const scope = 'test.example'
const yusuf = 'yusuf@test.example'
const as: Deps = { db, actor: yusuf, sign: signer(scope, yusuf, fixture(yusuf, 'laptop')) }

// The form the shell's view menu sends, its spec as given.
const form = (spec: string): Form => {
  const fields: Record<string, string> = { collection: 'tasks', name: 'Due this week', spec, published: 'false' }
  return { get: (name) => fields[name] ?? '', all: (name) => (name in fields ? [fields[name]] : []), file: () => null }
}
const views = async () => Number((await db.query<{ n: string }>(`SELECT count(*) AS n FROM circle.view WHERE circle = 'web'`)).rows[0].n)

before(async () => {
  await db.connect()
  // The view's own guard alone judges the write: every other guard on it,
  // the power's among them, is dropped, so what refuses it is the view.
  await db.query(`DELETE FROM cella.guard WHERE op = 'circle:view:save' AND fn <> 'circle.viewed(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
})

after(async () => {
  await db.end()
})

test('a spec that is no JSON object is refused by circle\'s rule in its words, and no view is saved', async () => {
  const specs = ['', '{"layout": "table"', '[{"layout": "table"}]', '"table"', '7', 'null']
  const out = await saveView(specs.map((spec) => forms.view(form(spec), 'web')), as)
  assert.deepEqual(out.applied, [])
  assert.equal(out.entry, null)
  assert.deepEqual(out.refused.map((r) => r.item), [0, 1, 2, 3, 4, 5])
  for (const r of out.refused) {
    assert.equal(r.reason, 'a view holds its spec, what its address says', specs[r.item])
    assert.equal(r.fix, 'Save the view as it is open.', specs[r.item])
  }
  assert.equal(await views(), 0)
})

test('a spec that is an object is saved as it was sent, beside one refused in the same call', async () => {
  const out = await saveView([forms.view(form('{"layout": "table", "sort": "due"}'), 'web'), forms.view(form('"table"'), 'web')], as)
  assert.equal(out.applied.length, 1, out.refused.map((r) => r.reason).join('; '))
  assert.notEqual(out.entry, null)
  assert.deepEqual(out.refused.map((r) => r.item), [1])
  const { rows } = await db.query<{ spec: unknown }>(`SELECT spec FROM circle.view WHERE circle = 'web'`)
  assert.deepEqual(rows, [{ spec: { layout: 'table', sort: 'due' } }])
})
