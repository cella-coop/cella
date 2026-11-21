// seed, proposals: loads a mock coop's proposals into the proposal
// schema, each with its authors and its revisions, the revisions patched
// one onto the other into one Loro document from one peer and frozen as
// each, its body the last revision's text or the text its authors wrote
// on since; and the proposals each motion weighed beside the one it
// adopts, into motion-proposal's. What a motion adopts is its action,
// which the motions carry in.

import { createDoc, edits, outline } from '../../apps/org/core/body/ts/src/models/index.ts'

export async function proposals(db, read, day) {
  const list = read('proposal').proposal ?? []
  let revisions = 0
  for (const p of list) {
    await db.query(
      `INSERT INTO proposal.proposal (id, title, circle, joint, state, created, opened, ended, motion, adopted)
       VALUES ($1, $2, coalesce($3, circle.assembly()), $4, $5, $6, $7, $8, $9, $10)`,
      [p.id, p.title, p.circle ?? null, p.joint ?? null, p.state, day(p.created), day(p.opened), day(p.ended), p.motion ?? null, p.adopted ?? null],
    )
    for (const person of p.author ?? []) {
      await db.query('INSERT INTO proposal.author (proposal, person, joined) VALUES ($1, $2, $3)', [p.id, person, day(p.created)])
    }
    const loro = createDoc(1n)
    for (const [i, r] of (p.revision ?? []).entries()) {
      edits.patch(loro, undefined, outline(r.block ?? [], `${p.id}@${i + 1}`))
      loro.commit()
      await db.query('INSERT INTO proposal.revision (proposal, n, revised, note, snapshot) VALUES ($1, $2, $3, $4, $5)', [
        p.id,
        i + 1,
        day(r.revised),
        r.note ?? '',
        loro.export({ mode: 'snapshot' }),
      ])
      revisions++
    }
    if (p.body) {
      edits.patch(loro, undefined, outline(p.body, `${p.id}'s body`))
      loro.commit()
    }
    if (p.body || (p.revision ?? []).length) {
      await db.query('UPDATE proposal.proposal SET body = $2 WHERE id = $1', [p.id, loro.export({ mode: 'snapshot' })])
    }
  }
  // New proposals number on from the fixture's last.
  const last = Math.max(0, ...list.map((p) => Number(p.id.slice(2))))
  if (last) {
    await db.query(`SELECT setval('proposal.number', $1)`, [last])
  }
  const weighed = read('graft.motion-proposal').consideration ?? []
  for (const c of weighed) {
    await db.query(
      `INSERT INTO motion_proposal.consideration (circle, motion, proposal, revision, considered)
       SELECT m.circle, $1, $2, $3, $4 FROM motion.motion m WHERE m.id = $1`,
      [c.motion, c.proposal, c.revision, day(c.considered)],
    )
  }
  return `${list.length} proposals, ${revisions} revisions, ${weighed.length} considerations`
}
