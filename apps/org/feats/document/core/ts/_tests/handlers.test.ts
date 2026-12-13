// Document's handlers on a database holding the app's core and this
// feat, each a write signed by a member who holds its power in the root:
// a creation, an edit, a version, two comments and an adoption write the
// rows evolve leaves, which their entries replay to, row for row; an
// edit, a version and an adoption of no document, an adoption of a
// version the document does not hold, a comment on no version and a
// creation of a taken id are refused before the append; and an adoption
// whose document another adoption moved since its load is refused. Run
// by `cella test slice document`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Db, Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { createDoc, edits } from '@cella/org-body/models'
import { replay, type Created, type Entry, type Saved } from '../shared/models/index.ts'
import { adopt } from '../server/handlers/adopt.ts'
import { comment } from '../server/handlers/comment.ts'
import { create } from '../server/handlers/create.ts'
import { edit } from '../server/handlers/edit.ts'
import { version } from '../server/handlers/version.ts'
import { merged } from '../server/handlers/loro.ts'
import { postgres } from '../server/drivers/pg/documents.ts'
import { against } from '../server/drivers/pg/replay.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const scope = 'handlers.example'
const writer = 'writer@handlers.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const paragraph = (text: string) => ({ type: 'paragraph' as const, runs: [{ text }], children: [] })

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (at) => {
        const loaded = await port.load(at)
        await after?.(tx)
        return loaded
      },
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
      },
    }
  }
  return { open, seen }
}

const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// The log's settled entries, in order, as `cella.fold_log` hands them to
// a fold.
async function logged(): Promise<Entry[]> {
  const { rows } = await db.query<Entry>(
    `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload
     FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
     WHERE l.settled ORDER BY l.n, i.at`,
  )
  return rows
}

// An edit appending a paragraph to a document's draft as it stands.
async function appending(document: string, text: string): Promise<Uint8Array> {
  const doc = await merged(postgres(db), document)
  const from = doc.version()
  edits.paste(doc, undefined, 1, [paragraph(text)])
  doc.commit()
  return doc.export({ mode: 'update', from })
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Writer')`, [writer])
  await db.query(`INSERT INTO person.device (key, address, label, enrolled) VALUES (decode($1, 'hex'), $2, 'laptop', '2025-01-01')`, [(await fixture(writer, 'laptop')).key, writer])
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-writer', $1, 'Writer')`, [root])
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-writer', $1, 'edit-document', 'm-test/edit-document', '2025-01-01')`, [root])
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-writer')`, [root, writer])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'document')`, [root])
})

after(async () => {
  await db.end()
})

test('each handler writes the rows evolve leaves, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const made = settledOf<Created>(await create({ title: 'House rules', blocks: [paragraph('The coop keeps its books open.')] }, as(writer), open))
  assert.equal(made.document, 'house-rules')
  assert.match(made.digest ?? '', /^[0-9a-f]{64}$/)
  settledOf(await create({ title: 'Blank page' }, as(writer), open))
  settledOf(await edit({ document: 'house-rules', update: await appending('house-rules', 'Every member reads them.') }, as(writer), open))
  const saved = settledOf<Saved>(await version({ document: 'house-rules' }, as(writer), open))
  assert.equal(saved.version, 'house-rules@1')
  assert.equal(settledOf<Saved>(await version({ document: 'house-rules' }, as(writer), open)).version, 'house-rules@2', 'a second save is the next version')
  settledOf(await comment({ version: saved.version, quote: 'books open', text: 'Which books?' }, as(writer), open))
  settledOf(await comment({ version: saved.version, quote: '', text: 'Ready to adopt.' }, as(writer), open))
  settledOf(await adopt({ document: 'house-rules', version: saved.version, base: null, motion: 'm-test-001' }, as(writer), open))

  const state = replay(await logged())
  // The fold writes a comment's text as `redacted` and records the
  // commitment it applied; a live write keeps the text, its commitment in
  // the log.
  const differ = await against(db, state)
  assert.deepEqual(differ.filter((d) => !/^comment \d+: |^commitment /.test(d)), [])
  assert.ok([...state.comments.values()].every((c) => /^[0-9a-f]{64}$/.test(c.text.commitment ?? '')), 'each comment\'s text stands as its commitment')
  const { rows } = await db.query<{ text: string; quote: string | null }>('SELECT text, quote FROM document.comment ORDER BY id')
  assert.deepEqual(rows, [{ text: 'Which books?', quote: 'books open' }, { text: 'Ready to adopt.', quote: null }])
  const plain = (await db.query<{ plain: string }>(`SELECT plain FROM document.version WHERE id = 'house-rules@1'`)).rows[0].plain
  assert.equal(plain, 'The coop keeps its books open.\nEvery member reads them.')
})

test('a write of no document, a version it does not hold, a comment on no version and a taken id are refused before the append', async () => {
  const { open, seen } = counted()
  const fresh = createDoc()
  edits.paste(fresh, undefined, 0, [paragraph('Nothing.')])
  fresh.commit()
  assert.equal(reason(await edit({ document: 'nothing', update: fresh.export({ mode: 'update' }) }, as(writer), open)), 'no document nothing')
  assert.equal(reason(await version({ document: 'nothing' }, as(writer), open)), 'no document nothing')
  assert.equal(reason(await adopt({ document: 'nothing', version: 'nothing@1', base: null, motion: 'm-test-002' }, as(writer), open)), 'no document nothing')
  assert.equal(
    reason(await adopt({ document: 'blank-page', version: 'house-rules@1', base: null, motion: 'm-test-002' }, as(writer), open)),
    'the document has no such version to adopt. Adopt a version the document holds.',
  )
  assert.equal(reason(await comment({ version: 'nothing@1', quote: '', text: 'Hello?' }, as(writer), open)), 'no version nothing@1')
  assert.equal(reason(await create({ title: 'House rules' }, as(writer), open)), 'a document house-rules exists already')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
})

test('an adoption whose document another adoption moved since its load is refused', async () => {
  settledOf(await create({ title: 'Rate card', blocks: [paragraph('Solidarity: 380 €')] }, as(writer), postgres))
  const saved = settledOf<Saved>(await version({ document: 'rate-card' }, as(writer), postgres))
  const { open } = counted((tx) =>
    tx.query(`INSERT INTO document.adoption (receipt, document, version, base, adopted) VALUES (cella.receipt(), 'rate-card', $1, NULL, cella.verdict_date())`, [saved.version]),
  )
  assert.equal(reason(await adopt({ document: 'rate-card', version: saved.version, base: null, motion: 'm-test-003' }, as(writer), open)), 'rate-card moved on since it was read')
  const { rows } = await db.query(`SELECT version FROM document.adoption WHERE document = 'rate-card'`)
  assert.deepEqual(rows, [], 'the refusal rolled the other write back with it')
})
