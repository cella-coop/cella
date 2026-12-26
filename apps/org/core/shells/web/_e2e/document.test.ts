// The document scenario, end to end on a seeded Lanterne: the 2027 rate card
// is edited together and adopted by m-2026-011. Edits are Loro updates to a
// tree of blocks that merge in any order; a version is a snapshot at a
// frontier, which the database canonicalises and hashes; a motion names
// the content it adopts by that hash, and adoption is ordered on its base
// and waits for the motion to close and pass on its roll. Run by `cella
// test` on a fresh database.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { draft } from '@cella/org-document/api'
import * as documentApi from '@cella/org-document/api'
import { canonical, createDoc, edits, hash, jcs, order, props, text } from '@cella/org-body/models'
import type { Frontier } from '@cella/org-document/models'
import * as motionApi from '@cella/org-motion/api'
import { close, propose } from '@cella/org-graft-membership-motion/api'
import { slice } from '@cella/org-graft-document-motion/api'
import { type Deps, single } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'

// Document's commands, each called with one item, answering its write's outcome.
const adopt = single(documentApi.adopt)
const comment = single(documentApi.comment)
const edit = single(documentApi.edit)
const version = single(documentApi.version)

// Motion's commands, each called with one item, answering its write's outcome.
const vote = single(motionApi.vote)

const su = new pg.Client()
let app: pg.Client

const malik = 'malik@lanterne.example'
const camille = 'camille@lanterne.example'
const card = 'rate-card-2027'

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const head = async () => Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? out.reason ?? '' : '')
const passes = async (d: string) => (await one<{ p: boolean }>('SELECT motion.passes($1) AS p', [d])).p
const adopted = async (d: string) => (await one<{ version: string } | undefined>('SELECT version FROM document.adopted WHERE document = $1', [d]))?.version
const motions = (db: pg.Client) => slice.extends?.motions.about?.(db) ?? Promise.resolve({})
const hashOf = async (v: string) => (await one<{ hash: string }>(`SELECT encode(hash, 'hex') AS hash FROM document.version WHERE id = $1`, [v])).hash

// The card's updates as a member's device holds them after syncing.
async function synced(peer: bigint) {
  const doc = createDoc(peer)
  const rows = await all<{ bytes: Buffer }>('SELECT bytes FROM document.update WHERE document = $1 ORDER BY receipt', [card])
  doc.importBatch(rows.map((r) => new Uint8Array(r.bytes)))
  return doc
}

// The block whose text starts so.
const block = (doc: ReturnType<typeof createDoc>, start: string) => {
  const found = order(doc).find((r) => text(doc, r.id).toString().startsWith(start))
  assert.ok(found, `no block starts “${start}”`)
  return found.id
}

// The card's Refs the reference index keeps, in the role `embeds`.
const cardRefs = async () =>
  (await all<{ to: string }>(`SELECT to_kind || '/' || to_id AS to FROM cella.ref WHERE from_kind = 'documents' AND from_id = $1 AND role = 'embeds' ORDER BY 1`, [card])).map((r) => r.to)

const sameFrontier = (a: Frontier, b: Frontier) =>
  assert.deepEqual([...a].sort((x, y) => x.peer.localeCompare(y.peer)), [...b].sort((x, y) => x.peer.localeCompare(y.peer)))

before(async () => {
  await su.connect()
  await on('2026-10-24')
})

after(async () => {
  await app.end()
  await su.end()
})

test('the seed carries the documents over: internal-rules@3 is adopted, the card\'s draft is @2, named by its hash', async () => {
  assert.equal(await head(), 1)
  assert.equal(await adopted('internal-rules'), 'internal-rules@3')
  assert.equal(await adopted(card), undefined)
  const v2 = await one<{ canonical: string; hash: string }>(`SELECT canonical, encode(hash, 'hex') AS hash FROM document.version WHERE id = 'rate-card-2027@2'`)
  const now = await draft(reader(app, malik), card)
  assert.equal(jcs(now), v2.canonical)
  assert.equal(hash(await synced(9n)), v2.hash, 'the browser previews the hash the database gave')
  const asked = await one<{ hash: string }>(`SELECT encode(hash, 'hex') AS hash FROM document_motion.adoption WHERE motion = 'm-2026-011'`)
  assert.equal(asked.hash, v2.hash, 'm-2026-011 names the content of @2')
  const remark = await one<{ author: string; quote: string; anchor: { block: string } | null }>(`SELECT author, quote, anchor FROM document.comment WHERE version = 'rate-card-2027@2'`)
  assert.equal(remark.author, malik)
  assert.equal(remark.quote, 'from 4 800 €')
  assert.ok(remark.anchor?.block, 'the comment is anchored to a block by cursors')
  // Carried in by the founding, whose entry states the Refs its carried
  // rows hold, the card is in the reference index before any edit.
  assert.deepEqual(await cardRefs(), ['motions/m-2026-011'], 'the carried card is in the index from the founding')
})

test('two editors\' concurrent Loro updates merge to one document', async () => {
  const base = await synced(11n)
  const from = base.version()
  const hers = await synced(21n)
  const his = await synced(11n)

  // Camille raises the day rate while Malik, offline, adds the renewal rule.
  const t = text(hers, block(hers, 'Standard: 560 €'))
  t.delete(10, 3)
  t.insert(10, '580')
  hers.commit()
  const last = order(his).filter((r) => r.depth === 0).at(-1)
  assert.ok(last)
  edits.after(his, last.id, 'paragraph', {}, [{ text: 'Retainers renewed before 1 March 2027 keep their 2026 rate.' }])
  his.commit()

  // The founding's Ref of the card dropped by hand, so the edit is seen
  // to restate it: a Ref that stays keeps the entry that first stored it.
  await su.query(`DELETE FROM cella.ref WHERE from_kind = 'documents' AND from_id = $1`, [card])
  assert.deepEqual(await cardRefs(), [])
  const a = await edit({ document: card, update: hers.export({ mode: 'update', from }) }, as(camille))
  const b = await edit({ document: card, update: his.export({ mode: 'update', from }) }, as(malik))
  assert.equal(a.state, 'settled')
  assert.equal(b.state, 'settled')
  assert.deepEqual([a.entry, b.entry], [2, 3])
  assert.deepEqual(await cardRefs(), ['motions/m-2026-011'], 'its first edit restates the card\'s embeds')
  assert.deepEqual(
    await all<{ entry: string }>(`SELECT entry::text FROM cella.ref WHERE from_kind = 'documents' AND from_id = $1`, [card]),
    [{ entry: '2' }],
    'stored again by the first edit\'s entry',
  )
  assert.match(b.value.digest, /^[0-9a-f]{64}$/)

  const merged = jcs(await draft(reader(app, malik), card))
  assert.match(merged, /"Standard: 580 €"/)
  assert.match(merged, /Retainers renewed before 1 March 2027 keep their 2026 rate\./)
  assert.doesNotMatch(merged, /560 €/)

  // Either device, merging the other's update, reaches the same document.
  hers.import(his.export({ mode: 'update', from }))
  his.import(hers.export({ mode: 'update', from }))
  assert.equal(jcs(canonical(hers)), merged)
  assert.equal(jcs(canonical(his)), merged)

  await assert.rejects(edit({ document: card, update: new Uint8Array([1, 2, 3]) }, as(malik)), /not a Loro update/)
  const broken = await synced(41n)
  const v = broken.version()
  edits.retype(broken, block(broken, 'Website'), 'heading', { level: 1.5 })
  broken.commit()
  await assert.rejects(edit({ document: card, update: broken.export({ mode: 'update', from: v }) }, as(malik)), /no canonical form/)
  assert.equal(await head(), 3)
})

test('saving a version snapshots the draft, and the database names it by its canonical hash', async () => {
  const saved = await version({ document: card }, as(malik))
  assert.equal(saved.state, 'settled')
  assert.equal(saved.value.version, 'rate-card-2027@3')
  const device = await synced(31n)
  const row = await one<{ canonical: string; hash: string; frontier: Frontier; vv: Record<string, number> }>(
    `SELECT canonical, encode(hash, 'hex') AS hash, frontier, vv FROM document.version WHERE id = 'rate-card-2027@3'`,
  )
  assert.equal(row.canonical, jcs(canonical(device)))
  assert.equal(row.hash, saved.value.hash)
  assert.equal(row.hash, hash(device))
  sameFrontier(row.frontier, device.frontiers() as Frontier)
  assert.deepEqual(row.vv, Object.fromEntries(device.version().toJSON()))

  // A version is the document at its frontier, however the draft moves on.
  const later = await synced(21n)
  edits.create(later, undefined, 0, 'paragraph', {}, [{ text: 'Draft' }])
  later.commit()
  await edit({ document: card, update: later.export({ mode: 'update', from: device.version() }) }, as(camille))
  device.import(later.export({ mode: 'update', from: device.version() }))
  assert.notEqual(hash(device), row.hash)
  device.checkout(row.frontier)
  assert.equal(hash(device), row.hash)
  device.checkoutToLatest()

  const v2 = await one<{ frontier: Frontier; hash: string }>(`SELECT frontier, encode(hash, 'hex') AS hash FROM document.version WHERE id = 'rate-card-2027@2'`)
  const again = await version({ document: card, frontier: v2.frontier }, as(malik))
  assert.equal(again.state, 'settled')
  assert.equal(again.value.version, 'rate-card-2027@4')
  assert.equal(again.value.hash, v2.hash, 'the document at @2\'s frontier hashes as @2 did')
})

test('a comment quotes its version, anchored by cursors; a quote the version lacks is refused', async () => {
  const noted = await comment({ version: 'rate-card-2027@3', quote: 'keep their 2026 rate', text: 'Nuvola is covered by this.' }, as(camille))
  assert.equal(noted.state, 'settled')
  const anchor = await one<{ anchor: { block: string; from: string; to: string } }>('SELECT anchor FROM document.comment WHERE id = $1', [noted.value.comment])
  assert.ok(anchor.anchor.from && anchor.anchor.to)
  const before = await head()
  const stray = await comment({ version: 'rate-card-2027@1', quote: 'keep their 2026 rate', text: 'Is this here?' }, as(camille))
  assert.equal(stray.state, 'refused', 'a confluent write may be refused at rung 1')
  assert.match(reason(stray), /rate-card-2027@1 does not hold the quoted text/)
  assert.equal(await head(), before)
})

test('a comment quoting nothing is on the version as a whole, unanchored', async () => {
  const whole = await comment({ version: 'rate-card-2027@3', quote: null, text: 'Ready for the assembly?' }, as(camille))
  assert.equal(whole.state, 'settled')
  const row = await one<{ quote: string | null; anchor: unknown }>('SELECT quote, anchor FROM document.comment WHERE id = $1', [whole.value.comment])
  assert.deepEqual(row, { quote: null, anchor: null })
})

test('adopting rate-card-2027@2 under m-2026-011 is refused while Malik objects and the motion fails', async () => {
  assert.equal(await passes('m-2026-011'), false)
  const before = await head()
  const early = await adopt({ document: card, version: 'rate-card-2027@2', base: null, motion: 'm-2026-011' }, as(camille))
  assert.equal(early.state, 'refused')
  assert.match(reason(early), /m-2026-011 is not closed/)
  assert.equal(early.state === 'refused' && early.verdict, before)
  assert.equal(await head(), before)
  assert.equal(await adopted(card), undefined)
})

test('once Malik consents and m-2026-011 closes, only content hashing as it names is adopted', async () => {
  const consents = await vote({ motion: 'm-2026-011', member: malik, stance: 'consent' }, as(malik))
  assert.equal(consents.state, 'settled')
  assert.equal(await passes('m-2026-011'), true)

  await on('2026-11-09')
  const closed = await close({ motion: 'm-2026-011' }, as(camille))
  assert.equal(closed.state, 'settled')

  const v2 = await hashOf('rate-card-2027@2')
  const wrong = await adopt({ document: card, version: 'rate-card-2027@3', base: null, motion: 'm-2026-011' }, as(camille))
  assert.match(reason(wrong), /^rate-card-2027@3 does not hash as m-2026-011 names it\. Adopt a version holding the content the members voted on\.$/)

  // @4 was saved at @2's frontier: the same content, the same hash, so the
  // motion's consent covers it; the base guard still names the first.
  const done = await adopt({ document: card, version: 'rate-card-2027@2', base: null, motion: 'm-2026-011' }, as(camille))
  assert.equal(done.state, 'settled')
  assert.deepEqual(done.value, { document: card, version: 'rate-card-2027@2', hash: v2, adopted: '2026-11-09', receipt: done.value.receipt })
  assert.equal(await adopted(card), 'rate-card-2027@2')
  const logged = await one<{ guards: { owner: string }[] }>('SELECT guards FROM cella.log WHERE n = $1', [done.entry])
  assert.deepEqual(logged.guards.map((r) => r.owner), ['circle-person', 'document', 'document', 'document-motion', 'motion', 'motion', 'motion', 'motion'])
})

test('a second adoption naming a stale base is refused, and uses no verdict number', async () => {
  const before = await head()
  const stale = await adopt({ document: card, version: 'rate-card-2027@4', base: null, motion: 'm-2026-011' }, as(malik))
  assert.equal(stale.state, 'refused')
  assert.match(reason(stale), /^rate-card-2027 moved: its adopted version is not the base\. Adopt again from the version now binding\.$/)
  assert.equal(stale.state === 'refused' && stale.verdict, before)
  assert.equal(await head(), before)
  assert.equal(Number((await one<{ count: string }>(`SELECT count(*) FROM document.adoption WHERE document = $1`, [card])).count), 1)
})

test('a new motion proposes adopting a version picked from the versions; one that does not exist is refused', async () => {
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [camille])
  const offered = (await motions(app)) as { versions: { value: string; label: string }[] }
  assert.ok(offered.versions.some((v) => v.value === 'internal-rules@3' && /, version 3$/.test(v.label)))
  const action = (version: string) => ({ circle: 'ag', title: `Adopt ${version}`, procedure: 'consent', deadline: '2026-12-31', body: '', actions: [{ kind: 'adopt', args: { version } }] })
  const out = await propose(action('internal-rules@3'), as(camille))
  assert.equal(out.state, 'settled', reason(out))
  const id = (out as { value: { motion: string } }).value.motion
  assert.deepEqual(
    await one(`SELECT document, version, encode(hash, 'hex') AS hash FROM document_motion.adoption WHERE motion = $1`, [id]),
    { document: 'internal-rules', version: 'internal-rules@3', hash: await hashOf('internal-rules@3') },
  )
  const before = await head()
  assert.match(reason(await propose(action('internal-rules@9'), as(camille))), /no version internal-rules@9/)
  assert.equal(await head(), before)
})

test('minutes are adopted as any document is: the assembly adopts its June minutes, picked from the versions', async () => {
  const minutes = 'minutes-ag-2026-06-20'
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [camille])
  const offered = (await motions(app)) as { versions: { value: string; label: string }[] }
  assert.ok(offered.versions.some((v) => v.value === `${minutes}@1`))
  const proposed = await propose(
    { circle: 'ag', title: 'Adopt the minutes of 20 June', procedure: 'consent', deadline: '2026-11-16', body: '', actions: [{ kind: 'adopt', args: { version: `${minutes}@1` } }] },
    as(camille),
  )
  assert.equal(proposed.state, 'settled', reason(proposed))
  const motion = (proposed as { value: { motion: string } }).value.motion
  const roll = await all<{ member: string }>(
    `SELECT r.member FROM motion.roll r JOIN membership.member m ON m.address = r.member WHERE r.motion = $1 AND m.status = 'active'`,
    [motion],
  )
  for (const { member } of roll) {
    assert.equal((await vote({ motion, member, stance: 'consent' }, as(member))).state, 'settled')
  }
  await on('2026-11-16')
  assert.equal((await close({ motion }, as(camille))).state, 'settled')
  const done = await adopt({ document: minutes, version: `${minutes}@1`, base: null, motion }, as(camille))
  assert.equal(done.state, 'settled', reason(done))
  assert.equal(await adopted(minutes), `${minutes}@1`)
})

// Two editors' updates, each made from the same draft on a device of its
// own, written at once, each on its own connection, so neither write has
// seen the other's when it begins.
async function atOnce(change: ((doc: ReturnType<typeof createDoc>) => void)[]) {
  const from = (await synced(51n)).version()
  const updates = await Promise.all(
    change.map(async (f, i) => {
      const doc = await synced(BigInt(61 + i))
      f(doc)
      doc.commit()
      return doc.export({ mode: 'update', from })
    }),
  )
  const clients = await Promise.all(
    change.map(async () => {
      const c = new pg.Client({ user: 'cella_app' })
      await c.connect()
      return c
    }),
  )
  const who = [camille, malik]
  // A barrier: the test holds the document's turn, so each write reads
  // the draft and appends its update, then waits; only once both wait
  // does it let them go, so neither read the other's update.
  const turn = `pg_advisory_lock(hashtext('document.update'), hashtext($1))`
  await su.query(`SELECT ${turn}`, [card])
  try {
    const writing = Promise.all(updates.map((update, i) => edit({ document: card, update }, { db: reader(clients[i], who[i]), actor: who[i], sign: sign(who[i]) })))
    for (let i = 0; ; i++) {
      const { rows } = await su.query<{ n: string }>(
        `SELECT count(*) AS n FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
         WHERE l.locktype = 'advisory' AND NOT l.granted AND a.usename = 'cella_app' AND l.classid = hashtext('document.update')::oid AND l.objid = hashtext($1)::oid`,
        [card],
      )
      if (Number(rows[0].n) === change.length) {
        break
      }
      assert.ok(i < 200, 'both writes reach the document\'s turn')
      await new Promise((r) => setTimeout(r, 25))
    }
    await su.query(`SELECT pg_advisory_unlock(hashtext('document.update'), hashtext($1))`, [card])
    const outs = await writing
    assert.deepEqual(outs.map((o) => o.state), ['settled', 'settled'], outs.map(reason).join('; '))
  } finally {
    await su.query('SELECT pg_advisory_unlock_all()')
    await Promise.all(clients.map((c) => c.end()))
  }
}

// The card's embeds as the reference index keeps them.
const indexed = async () =>
  (await all<{ to: string }>(`SELECT to_kind || '/' || to_id AS to FROM cella.ref WHERE from_kind = 'documents' AND from_id = $1 AND role = 'embeds' ORDER BY 1`, [card])).map((r) => r.to)

// The card's embeds as its merged draft holds them, each once.
const drafted = async () => {
  const doc = await synced(81n)
  const out = new Set<string>()
  const walk = (bs: { type: string; embed?: unknown; ref?: unknown; children?: unknown[] }[]) =>
    bs.forEach((b) => {
      if (b.type === 'embed' && b.ref) out.add(`${b.embed}/${b.ref}`)
      walk((b.children ?? []) as typeof bs)
    })
  walk(canonical(doc).blocks as unknown as Parameters<typeof walk>[0])
  return [...out].sort()
}

// The embed blocks of a Ref in a device's draft.
const embeds = (doc: ReturnType<typeof createDoc>, ref: string) =>
  order(doc).filter((r) => {
    const p = props(doc, r.id)
    return `${p.embed}/${p.ref}` === ref
  })

test("two editors' concurrent edits each embedding a record keep both in the reference index", async () => {
  const had = await indexed()
  const meeting = (await one<{ id: string }>('SELECT id FROM meeting.meeting ORDER BY id LIMIT 1')).id
  const added = ['motions/m-2026-007', `meetings/${meeting}`]
  assert.ok(added.every((r) => !had.includes(r)), 'the card embeds neither yet')
  await atOnce(
    added.map((r) => (doc) => {
      const last = order(doc).filter((x) => x.depth === 0).at(-1)
      assert.ok(last)
      const [embed, ref] = r.split('/')
      edits.after(doc, last.id, 'embed', { embed, ref })
    }),
  )
  assert.deepEqual(await indexed(), [...had, ...added].sort())
  assert.deepEqual(await indexed(), await drafted(), 'the index holds what the merged draft embeds')
})

test('two editors each deleting one of two blocks embedding a record leave the index without it, as the merged draft is', async () => {
  const ref = 'motions/m-2026-007'
  // A second block embedding the same motion, so the draft holds it twice.
  const doc = await synced(91n)
  const v = doc.version()
  edits.after(doc, embeds(doc, ref)[0].id, 'embed', { embed: 'motions', ref: 'm-2026-007' })
  doc.commit()
  assert.equal((await edit({ document: card, update: doc.export({ mode: 'update', from: v }) }, as(camille))).state, 'settled')
  assert.equal(embeds(await synced(92n), ref).length, 2)
  assert.ok((await indexed()).includes(ref))

  // Each removes a different one: either alone still embeds the motion,
  // the two merged do not.
  await atOnce([0, 1].map((i) => (d) => edits.drop(d, embeds(d, ref)[i].id)))
  assert.equal(embeds(await synced(93n), ref).length, 0)
  assert.ok(!(await indexed()).includes(ref), 'the index no longer holds the motion')
  assert.deepEqual(await indexed(), await drafted(), 'the index holds what the merged draft embeds')
})


test('the log verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
  const log = await one<{ count: string; max: string }>('SELECT count(*), max(n) FROM cella.log')
  assert.deepEqual([Number(log.count), Number(log.max)], [await head(), await head()])
})
