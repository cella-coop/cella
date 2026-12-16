// Document's handlers on a database holding the app's core and this
// feat, each a write signed by a member who holds its power in the root:
// a creation, an edit, a version, two comments and an adoption write the
// rows evolve leaves, which their entries replay to, row for row; an
// edit, a version and an adoption of no document, an adoption of a
// version the document does not hold, a comment on no version and a
// creation of a taken id are refused before the append; and an adoption
// whose document another adoption moved since its load is refused. Each
// command takes a list and answers what applied and what was refused: a
// call of comments, one on no version, applies the others as one entry,
// and a call of edits, one of no document, applies none and is no entry;
// each edit of a call is checked on the draft the one before it left, so
// an update standing on the call's last applies with it, and one leaving
// that draft no canonical form is thrown.
// Run by `cella test slice document`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Called, Db, Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { canonical, childrenOf, createDoc, edits, plain } from '@cella/org-body/models'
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
// A call of one's refusal, or that it applied.
const reason = (out: Called<unknown>) => out.refused[0]?.reason ?? 'applied'
const paragraph = (text: string) => ({ type: 'paragraph' as const, runs: [{ text }], children: [] })

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: () => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (at) => {
        const loaded = await port.load(at)
        await after?.()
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

// A call of one's value, where it applied.
const settledOf = <T>(out: Called<T>): T => {
  assert.equal(out.refused.length, 0, reason(out))
  assert.ok(out.entry !== null, 'the call is an entry')
  return out.applied[0]
}

// The log's settled entries, in order, as `cella.fold_log` hands them to
// a fold.
async function logged(): Promise<Entry[]> {
  const { rows } = await db.query<Entry>(
    `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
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
  const made = settledOf<Created>(await create([{ title: 'House rules', blocks: [paragraph('The coop keeps its books open.')] }], as(writer), open))
  assert.equal(made.document, 'house-rules')
  assert.match(made.digest ?? '', /^[0-9a-f]{64}$/)
  settledOf(await create([{ title: 'Blank page' }], as(writer), open))
  settledOf(await edit([{ document: 'house-rules', update: await appending('house-rules', 'Every member reads them.') }], as(writer), open))
  const saved = settledOf<Saved>(await version([{ document: 'house-rules' }], as(writer), open))
  assert.equal(saved.version, 'house-rules@1')
  assert.equal(settledOf<Saved>(await version([{ document: 'house-rules' }], as(writer), open)).version, 'house-rules@2', 'a second save is the next version')
  settledOf(await comment([{ version: saved.version, quote: 'books open', text: 'Which books?' }], as(writer), open))
  settledOf(await comment([{ version: saved.version, quote: '', text: 'Ready to adopt.' }], as(writer), open))
  settledOf(await adopt([{ document: 'house-rules', version: saved.version, base: null, motion: 'm-test-001' }], as(writer), open))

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
  assert.equal(reason(await edit([{ document: 'nothing', update: fresh.export({ mode: 'update' }) }], as(writer), open)), 'no document nothing')
  assert.equal(reason(await version([{ document: 'nothing' }], as(writer), open)), 'no document nothing')
  assert.equal(reason(await adopt([{ document: 'nothing', version: 'nothing@1', base: null, motion: 'm-test-002' }], as(writer), open)), 'no document nothing')
  assert.equal(
    reason(await adopt([{ document: 'blank-page', version: 'house-rules@1', base: null, motion: 'm-test-002' }], as(writer), open)),
    'the document has no such version to adopt. Adopt a version the document holds.',
  )
  assert.equal(reason(await comment([{ version: 'nothing@1', quote: '', text: 'Hello?' }], as(writer), open)), 'no version nothing@1')
  assert.equal(reason(await create([{ title: 'House rules' }], as(writer), open)), 'a document house-rules exists already')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
})

test('an adoption whose document another adoption moved since its load is refused', async () => {
  settledOf(await create([{ title: 'Rate card', blocks: [paragraph('Solidarity: 380 €')] }], as(writer), postgres))
  const saved = settledOf<Saved>(await version([{ document: 'rate-card' }], as(writer), postgres))
  const { open } = counted(() =>
    db.query(`INSERT INTO document.adoption (receipt, document, version, base, adopted) VALUES (cella.receipt(), 'rate-card', $1, NULL, cella.verdict_date())`, [saved.version]),
  )
  assert.equal(reason(await adopt([{ document: 'rate-card', version: saved.version, base: null, motion: 'm-test-003' }], as(writer), open)), 'rate-card moved on since it was read')
  const { rows } = await db.query(`SELECT version FROM document.adoption WHERE document = 'rate-card'`)
  assert.deepEqual(rows, [{ version: saved.version }], 'the other write stands, and the refused one wrote nothing')
})

test('a call of several is one entry, applying each item that stands where it is not atomic and none where it is', async () => {
  const { open } = counted()
  const before = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).rows[0].n
  const noted = await comment(
    [
      { version: 'house-rules@1', quote: '', text: 'Shall we print them?' },
      { version: 'nothing@1', quote: '', text: 'Hello?' },
      { version: 'house-rules@2', quote: 'books open', text: 'All of them.' },
    ],
    as(writer),
    open,
  )
  assert.equal(noted.applied.length, 2, 'the comments on a version there applied')
  assert.deepEqual(noted.refused, [{ item: 1, reason: 'no version nothing@1', fix: null }])
  assert.ok(noted.entry !== null)
  const after = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).rows[0].n
  assert.equal(after, before + 1, 'a call of several is one entry')

  const updates = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM document.update')).rows[0].n
  const fresh = createDoc()
  edits.paste(fresh, undefined, 0, [paragraph('Nothing.')])
  fresh.commit()
  const edited = await edit(
    [
      { document: 'house-rules', update: await appending('house-rules', 'Members sign them.') },
      { document: 'nothing', update: fresh.export({ mode: 'update' }) },
    ],
    as(writer),
    open,
  )
  assert.deepEqual(edited.applied, [])
  assert.equal(edited.entry, null, 'an atomic call one item refused is no entry')
  assert.equal(edited.refused[1].reason, 'no document nothing')
  assert.match(edited.refused[0].reason, /the call is atomic and item 1 was refused/)
  assert.equal((await db.query<{ n: number }>('SELECT count(*)::int AS n FROM document.update')).rows[0].n, updates, 'the update that stood rolled back with the call')
})

test('a call of edits checks each update on the draft the one before it left', async () => {
  const { open } = counted()
  const text = async () => plain(canonical(await merged(postgres(db), 'rate-card')))
  const doc = await merged(postgres(db), 'rate-card')
  const from = doc.version()
  edits.paste(doc, undefined, 1, [paragraph('Supporting: 240 €')])
  doc.commit()
  const first = doc.export({ mode: 'update', from })
  const mid = doc.version()
  edits.paste(doc, undefined, 2, [paragraph('Standard: 310 €')])
  doc.commit()
  const second = doc.export({ mode: 'update', from: mid })
  const edited = await edit([{ document: 'rate-card', update: first }, { document: 'rate-card', update: second }], as(writer), open)
  assert.equal(edited.applied.length, 2, 'the update standing on the one before it applied with it')
  assert.equal(await text(), 'Solidarity: 380 €\nSupporting: 240 €\nStandard: 310 €')

  // An update that leaves the draft no canonical form only once the one
  // before it in the call has applied: checked on the draft before the
  // call, it waits on that one and reads as nothing.
  const later = await merged(postgres(db), 'rate-card')
  const at = later.version()
  edits.paste(later, undefined, 3, [paragraph('Founding: 120 €')])
  later.commit()
  const third = later.export({ mode: 'update', from: at })
  const then = later.version()
  childrenOf(later, undefined)[3].data.set('type', 'bogus')
  later.commit()
  const broken = later.export({ mode: 'update', from: then })
  await assert.rejects(
    edit([{ document: 'rate-card', update: third }, { document: 'rate-card', update: broken }], as(writer), open),
    /rate-card: the edit leaves no canonical form: unknown block type "bogus"/,
  )
  assert.equal(await text(), 'Solidarity: 380 €\nSupporting: 240 €\nStandard: 310 €', 'nothing of the call applied')
})
