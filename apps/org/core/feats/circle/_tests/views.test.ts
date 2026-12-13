// A circle's view saved through its form, on a database holding only the
// app's core: a spec its form sends that is no JSON object, unparseable,
// a list or a string, is refused by `circle.viewed` in its own words,
// never saved as an empty spec nor failing on the table's check, and
// leaves no view; one that is an object is saved as it was sent. Run by
// `cella test slice circle`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Deps, Form } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { view } from '../server/api/index.ts'
import * as forms from '../server/api/forms.ts'

const db = new pg.Client()
const scope = 'test.example'
const yusuf = 'yusuf@test.example'
const as: Deps = { db, actor: yusuf, sign: signer(scope, yusuf, fixture(yusuf, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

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
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
})

after(async () => {
  await db.end()
})

test('a spec that is no JSON object is refused by the view guard in its words, and no view is saved', async () => {
  for (const spec of ['', '{"layout": "table"', '[{"layout": "table"}]', '"table"', '7', 'null']) {
    assert.match(reason(await view(forms.view(form(spec), 'web'), as)), /^a view holds its spec, what its address says: save the view as it is open$/, spec)
  }
  assert.equal(await views(), 0)
})

test('a spec that is an object is saved as it was sent', async () => {
  const out = await view(forms.view(form('{"layout": "table", "sort": "due"}'), 'web'), as)
  assert.equal(out.state, 'settled', reason(out))
  const { rows } = await db.query<{ spec: unknown }>(`SELECT spec FROM circle.view WHERE circle = 'web'`)
  assert.deepEqual(rows, [{ spec: { layout: 'table', sort: 'due' } }])
})
