// seed, files: loads a mock coop's blobs into core blob, each one's bytes
// read from the fixture's files/ directory: the files the file feat keeps,
// each pointing at its blob of the same number, the grafts that attach
// them (expense-file's receipts), and the attachments on records
// (blob.toml), each in the circle its record's feat finds it in. The
// expenses, members and workers load first.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export async function files(db, read, day, dir) {
  const blob = async (id, b) => {
    const bytes = readFileSync(join(dir, 'files', b.name))
    await db.query(
      `INSERT INTO blob.blob (id, class, subject, name, type, size, bytes, uploader, uploaded)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [id, b.class, b.subject ?? null, b.name, b.type, bytes.length, bytes, b.uploader, day(b.uploaded)],
    )
  }
  const kept = read('file').file ?? []
  for (const f of kept) {
    const id = `bl-${f.id.slice(3)}`
    await blob(id, f)
    await db.query('INSERT INTO file.file (id, blob, class, subject, uploader) VALUES ($1, $2, $3, $4, $5)', [
      f.id, id, f.class, f.subject ?? null, f.uploader,
    ])
  }
  const attached = read('blob').attachment ?? []
  for (const a of attached) {
    await blob(a.blob, a)
    const { rows } = await db.query("SELECT cella.host('blob:attachment:attach', $1) ->> 'circle' AS circle", [a.record])
    await db.query('INSERT INTO blob.attachment (id, circle, record, blob) VALUES ($1, $2, $3, $4)', [a.id, rows[0].circle, a.record, a.blob])
  }
  const number = (ids) => Math.max(0, ...ids.map((id) => Number(id.slice(3))))
  if (kept.length) {
    await db.query(`SELECT setval('file.number', $1)`, [number(kept.map((f) => f.id))])
  }
  if (kept.length || attached.length) {
    await db.query(`SELECT setval('blob.number', $1)`, [number([...kept.map((f) => f.id), ...attached.map((a) => a.blob)])])
  }
  if (attached.length) {
    await db.query(`SELECT setval('blob.attached', $1)`, [number(attached.map((a) => a.id))])
  }
  for (const r of read('graft.expense-file').receipt ?? []) {
    await db.query('INSERT INTO expense_file.receipt (expense, file) VALUES ($1, $2)', [r.expense, r.file])
  }
  return `${kept.length} files, ${attached.length} attachments`
}
