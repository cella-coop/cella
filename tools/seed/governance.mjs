// seed, governance: what each motion decides, its options and actions, in
// the order proposed, before any stance is given on it, and the ballots
// that give a stance; and each invitation taken up
// (membership's), with the first device it enrolled, whose TEST-ONLY key is
// derived from the invitee's address and the device's label, as every
// fixture device's is, so the tests can sign as the invitee.

import { fixture } from '../../apps/org/core/libs/sign/ts/src/index.ts'

// A motion's options, from motion.toml's `[[motion.option]]`, numbered in
// file order, each its one line in its proposer's words; the document an
// option links is pinned once the documents are in (`linked`).
export async function options(db, d) {
  for (const [i, o] of (d.option ?? []).entries()) {
    await db.query('INSERT INTO motion.option (motion, n, proposer, text) VALUES ($1, $2, $3, $4)', [d.id, i + 1, d.proposer, o.text])
  }
  return (d.option ?? []).length
}

// A motion's actions, from motion.toml's `[[motion.action]]`, each of the
// option whose `actions` names its number, or the motion's own.
export async function actions(db, d) {
  const of = new Map((d.option ?? []).flatMap((o, i) => (o.actions ?? []).map((n) => [n, i + 1])))
  for (const [i, m] of (d.action ?? []).entries()) {
    await db.query('INSERT INTO motion.action (motion, n, kind, args, option) VALUES ($1, $2, $3, $4, $5)', [d.id, i + 1, m.kind, m.args ?? {}, of.get(i + 1) ?? null])
  }
  return (d.action ?? []).length
}

// Each option linking a document, by the version it names
// (`four-day-week@2`): its Ref, that version and the hash the database
// gave it, as the proposal's entry carries them, so the members weighed
// that content. Run once the documents' versions are in. Returns how
// many.
export async function linked(db, motions) {
  let n = 0
  for (const d of motions) {
    for (const [i, o] of (d.option ?? []).entries()) {
      if (!o.document) {
        continue
      }
      const { rowCount } = await db.query(
        `UPDATE motion.option o SET link = 'documents/' || v.document, version = v.id, hash = encode(v.hash, 'hex')
           FROM document.version v WHERE v.id = $3 AND o.motion = $1 AND o.n = $2`,
        [d.id, i + 1, o.document],
      )
      if (!rowCount) {
        throw new Error(`option ${i + 1} of ${d.id} links ${o.document}, which is no version of a document`)
      }
      n++
    }
  }
  return n
}

// A member's ranked ballot, from a stance's `ballot`, cast under its
// receipt just before the stance it gives, its ranks as an open motion's
// entry keeps them.
export async function ballot(db, d, v, receipt, day) {
  await db.query(
    `INSERT INTO motion.ballot (receipt, motion, member, ranks, at) VALUES (${receipt}, $1, $2, $3::jsonb::text, $4)`,
    [d.id, v.member, JSON.stringify(v.ballot), day(v.at)],
  )
}

// The policies a closed motion adopted, from its actions of kind `policy`:
// each kept in the register as `policy.adopt` keeps it, protected by the
// procedure it names, if any, taking the default it names, if any,
// adopted the day the motion closed and applying from then, or from the
// day it names; the motion's electorate kept with the circles as the
// policy's; a procedure policy's values copied into the procedure they make, a
// mandate policy's into the mandate it grants and a right policy's into
// its right, as the motion feat's
// `adopt` does, and a rule of the capital's or the work share's terms
// into them, as account-motion and motion-returns carry them, and a
// choice policy into the choices, as motion-proposal copies it; of a
// motion of options, only the chosen option's and the motion's own, as
// its close carries out. Returns how many.
export async function adopted(db, d) {
  const closed = new Date(d.closed).toISOString().slice(0, 10)
  const of = new Map((d.option ?? []).flatMap((o, i) => (o.actions ?? []).map((n) => [n, i + 1])))
  const chosen = of.size ? (await db.query('SELECT motion.chosen($1) AS c', [d.id])).rows[0].c : null
  let n = 0
  for (const [i, m] of (d.action ?? []).entries()) {
    if (m.kind !== 'policy' || (of.has(i + 1) && of.get(i + 1) !== chosen)) {
      continue
    }
    const a = m.args
    const applies = a.from && a.from > closed ? a.from : closed
    const { rows } = await db.query('SELECT policy.adopt($1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, $11) AS id', [
      d.circle, a.kind, a.wording, a.friendly ?? null, d.id, i + 1, applies, a.until ?? null, a.replaces ?? null, a.protected ?? null, a.takes ?? null,
    ])
    await db.query('UPDATE policy.policy SET adopted = $2 WHERE id = $1', [rows[0].id, closed])
    await db.query('SELECT motion.procedure_from($1)', [rows[0].id])
    await db.query('SELECT motion.elect($1)', [rows[0].id])
    await db.query('SELECT circle_policy.mandate_from($1)', [rows[0].id])
    await db.query('SELECT account.terms_from($1)', [rows[0].id])
    await db.query('SELECT returns.terms_from($1)', [rows[0].id])
    await db.query('SELECT motion_proposal.choices_from($1)', [rows[0].id])
    n++
  }
  return n
}

// The invitations taken up, from membership.toml's `[[invitation]]`: each
// enrolled its first device on the day it was accepted, by no device.
export async function invitations(db, read) {
  const list = read('membership').invitation ?? []
  for (const i of list) {
    const { key } = await fixture(i.member, i.label)
    const accepted = new Date(i.accepted).toISOString().slice(0, 10)
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($2, 'hex'), 'ed25519', $1, $3, $4)`, [i.member, key, i.label, accepted])
    await db.query(`INSERT INTO membership.invitation (member, key, label, accepted) VALUES ($1, decode($2, 'hex'), $3, $4)`, [i.member, key, i.label, accepted])
  }
  return list.length
}
