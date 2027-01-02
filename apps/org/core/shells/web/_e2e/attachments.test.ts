// The attachments scenario, end to end on a seeded Lanterne, through the
// built shell: Inès's contract, attached to her worker record by Camille
// as manager, opens to Inès and to Camille, who read her record. Every
// member of Lanterne reads every worker, so a viewer who cannot read the
// record is shown on Sofia's receipt, a file Thomas cannot read: an
// attachment tied to it is none to him, its bytes answering 404 as one
// that is not there, while Sofia opens it. Camille attaches an amendment
// from Inès's Work tab by blob's own command, under hire-worker, the
// power employment's socket names, committed to in the log, never its
// bytes; Thomas, who does not hire, may not. Camille files a record of her
// own on her member record, by file-record, the power membership's socket
// names, and not on Hugo's. Attachments are read behind the record's own
// read (blob's index.md, "Reads"). Run by `cella test e2e attachments`.
// covers: employment membership

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)

const camille = 'camille@lanterne.example'
const ines = 'ines@lanterne.example'
const thomas = 'thomas@lanterne.example'
const sofia = 'sofia@lanterne.example'

const pdf = (text: string) => ({ name: `${text.replace(/\W+/g, '-')}.pdf`, type: 'application/pdf', bytes: new TextEncoder().encode(`%PDF-1.4\n% ${text}\n%%EOF\n`) })

before(async () => {
  await su.connect()
  await shell.start('2026-10-24')
})

after(async () => {
  await shell.stop()
  await su.end()
})

test('Inès\'s contract opens to her and to Camille, who read her worker record', async () => {
  const { rows } = await su.query<{ id: string; record: string }>('SELECT id, record FROM blob.attachment ORDER BY id')
  assert.deepEqual(rows, [
    { id: 'at-0001', record: `workers/${ines}` },
    { id: 'at-0002', record: `members/${camille}` },
  ])
  for (const who of [ines, camille]) {
    const opened = await shell.page('/attachments/at-0001/content', who)
    assert.equal(opened.status, 200, who)
    assert.equal(opened.type, 'application/pdf')
    assert.match(opened.text, /^%PDF/)
  }
  const page = await shell.page(`/people/${ines}?tab=work`, camille)
  assert.match(page.text, /employment-contract-ines-haddad\.pdf/)
})

test('a viewer who cannot read a record reads neither its attachments nor their bytes', async () => {
  // An attachment on Sofia's receipt, fi-0004, written past the notary
  // as a fixture row, no command attaching to a file, and removed after.
  await su.query('BEGIN')
  await su.query(`SET LOCAL session_replication_role = replica`)
  await su.query(`INSERT INTO blob.blob (id, class, subject, name, type, size, bytes, uploader, uploaded)
                  VALUES ('bl-9901', 'expense-receipt', $1, 'note.pdf', 'application/pdf', 4, '\\x25504446', $1, '2026-10-20')`, [sofia])
  await su.query(`INSERT INTO blob.attachment (id, circle, record, blob) VALUES ('at-9901', circle.assembly(), 'files/fi-0004', 'bl-9901')`)
  await su.query('COMMIT')
  assert.equal((await shell.page('/files/fi-0004/content', thomas)).status, 404, 'Thomas reads no receipt of Sofia\'s')
  assert.equal((await shell.page('/attachments/at-9901/content', thomas)).status, 404)
  assert.equal((await shell.page('/attachments/at-9901/content', sofia)).status, 200)
  assert.equal((await shell.page('/attachments/at-9999/content', camille)).status, 404)
  // Gone again, so the scenario's log still folds to its state.
  await su.query('BEGIN')
  await su.query(`SET LOCAL session_replication_role = replica`)
  await su.query(`DELETE FROM blob.attachment WHERE id = 'at-9901'`)
  await su.query(`DELETE FROM blob.blob WHERE id = 'bl-9901'`)
  await su.query('COMMIT')
})

test('Camille attaches an amendment to Inès\'s record, committed to in the log; Thomas may not', async () => {
  const done = await shell.upload(`/people/${ines}`, 'attach', {}, { record: pdf('avenant 1') }, camille)
  assert.equal(done.state, 'settled', done.reason)
  const { rows } = await su.query<{ class: string; subject: string; record: string }>(
    `SELECT b.class, b.subject, a.record FROM blob.attachment a JOIN blob.blob b ON b.id = a.blob WHERE b.name = 'avenant-1.pdf'`,
  )
  assert.deepEqual(rows, [{ class: 'payroll', subject: ines, record: `workers/${ines}` }])
  const logged = (await su.query<{ form: Record<string, any> }>('SELECT form FROM cella.log WHERE n = $1', [done.entry])).rows[0].form
  assert.ok(!JSON.stringify(logged).includes('avenant-1'), 'the record\'s name is committed to, not logged')
  const page = await shell.page(`/people/${ines}?tab=work`, camille)
  assert.match(page.text, /avenant-1\.pdf/)
  const refused = await shell.upload(`/people/${ines}`, 'attach', {}, { record: pdf('avenant 2') }, thomas)
  assert.notEqual(refused.state, 'settled')
})

test('Camille files a record of her own on her member record, and not on Hugo\'s', async () => {
  const own = await shell.upload(`/people/${camille}`, 'file', {}, { record: pdf('rib') }, camille)
  assert.equal(own.state, 'settled', own.reason)
  const { rows } = await su.query<{ class: string; subject: string; record: string }>(
    `SELECT b.class, b.subject, a.record FROM blob.attachment a JOIN blob.blob b ON b.id = a.blob WHERE b.name = 'rib.pdf'`,
  )
  assert.deepEqual(rows, [{ class: 'profile', subject: camille, record: `members/${camille}` }])
  const page = await shell.page(`/people/${camille}?tab=membership`, camille)
  assert.match(page.text, /share-subscription-camille\.pdf/)
  assert.match(page.text, /rib\.pdf/)
  const other = await shell.upload('/people/hugo@lanterne.example', 'file', {}, { record: pdf('rib hugo') }, camille)
  assert.equal(other.state, 'refused')
  assert.match(other.reason ?? '', /holds file-record by no mandate covering .* over its holder's own records alone, and the write concerns another person's/)
})
