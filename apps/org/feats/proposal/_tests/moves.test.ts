// The proposal lifecycle's trigger (`proposal.moves`), on a database
// holding the app's core and this feat: its writes that move a proposal,
// publishing, withdrawing and adopting it, made through their handlers
// from each state, settle and are refused alike with the trigger
// disabled, as the table stood before it, and enabled, each settling
// only on a move the lifecycle declares; and an update outside them is
// refused by the trigger, whatever wrote it. Run by `cella test slice
// proposal`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { createDoc, edits } from '@cella/org-body/models'
import { adopt, publish, withdraw } from '../server/api/index.ts'
import { status, states } from '../shared/models/index.ts'

const db = new pg.Client()
const scope = 'moves.example'
const sacha = 'sacha@moves.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R

const snapshot = () => {
  const doc = createDoc(9n)
  edits.paste(doc, undefined, 0, [{ type: 'paragraph', runs: [{ text: 'Open on Saturdays.' }], children: [] }])
  return Buffer.from(doc.export({ mode: 'snapshot' }))
}

// A proposal in a state, as its writes leave one there, Sacha its
// author, holding its first revision.
async function proposal(id: string, state: string) {
  const opened = state === 'draft' ? null : '2026-10-20'
  const ended = state === 'adopted' || state === 'withdrawn' ? '2026-10-22' : null
  await db.query(
    `INSERT INTO proposal.proposal (id, title, state, created, opened, ended, motion, adopted)
     VALUES ($1, 'Open on Saturdays', $2, '2026-10-19', $3, $4, $5, $6)`,
    [id, state, opened, ended, state === 'adopted' ? 'm-moves' : null, state === 'adopted' ? 1 : null],
  )
  await db.query(`INSERT INTO proposal.author (proposal, person, joined) VALUES ($1, $2, '2026-10-19')`, [id, sacha])
  await db.query(`INSERT INTO proposal.revision (proposal, n, revised, snapshot) VALUES ($1, 1, '2026-10-19', $2)`, [id, snapshot()])
}

// Each write that moves a proposal, by its handler.
const writes = {
  publish: (proposal: string) => publish({ proposal }, as(sacha)),
  withdraw: (proposal: string) => withdraw({ proposal }, as(sacha)),
  adopt: (proposal: string) => adopt({ proposal, revision: 1, motion: 'm-moves' }, as(sacha)),
}

// What each write makes of a proposal in each state: whether it settled,
// why it was refused, and the state it leaves.
async function verdicts(phase: string) {
  const out: Record<string, { state: string; reason?: string; left: string }> = {}
  for (const [verb, made] of Object.entries(writes)) {
    for (const from of states) {
      const id = `p-${phase}-${verb}-${from}`
      await proposal(id, from)
      const r = (await made(id)) as { state: string; reason?: string }
      const { left } = await one<{ left: string }>('SELECT state AS left FROM proposal.proposal WHERE id = $1', [id])
      out[`${verb} ${from}`] = { state: r.state, reason: r.reason?.replaceAll(id, 'p'), left }
    }
  }
  return out
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Sacha')`, [sacha])
  await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(sacha, 'laptop')).key, sacha])
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  const root = (await one<{ id: string }>('SELECT circle.assembly() AS id')).id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('moves-authors', $1, 'Authors')`, [root])
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('moves-authors', $1, 'discuss', 'm-test/discuss', '2025-01-01')`, [root])
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'moves-authors')`, [root, sacha])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'proposal')`, [root])
  // Adopting is the adopting circle's motion's, which motion-proposal
  // registers; with no motion here, the participant's power stands in.
  await db.query(`INSERT INTO cella.power (op, power, amount, owner) VALUES ('proposal:proposal:adopt', 'discuss', NULL, 'proposal')`)
})

after(async () => {
  await db.end()
})

test('each write settles and is refused alike with the trigger and without it, settling only on a move the lifecycle declares', async () => {
  await db.query('ALTER TABLE proposal.proposal DISABLE TRIGGER moves')
  const without = await verdicts('before')
  await db.query('ALTER TABLE proposal.proposal ENABLE TRIGGER moves')
  const withTrigger = await verdicts('after')
  assert.deepEqual(withTrigger, without)
  const settled = Object.entries(withTrigger).filter(([, v]) => v.state === 'settled').map(([k, v]) => `${k} -> ${v.left}`)
  assert.deepEqual(settled, ['publish draft -> open', 'withdraw draft -> withdrawn', 'withdraw open -> withdrawn', 'adopt open -> adopted'])
  for (const [k, v] of Object.entries(withTrigger)) {
    const [verb, from] = k.split(' ')
    assert.equal(v.state === 'settled', status.moves[`proposal:proposal:${verb}` as keyof typeof status.moves].from.includes(from as never), k)
    assert.equal(v.left, v.state === 'settled' ? status.moves[`proposal:proposal:${verb}` as keyof typeof status.moves].to : from, k)
  }
})

test('an update outside the lifecycle is refused by the trigger, whatever wrote it', async () => {
  await proposal('p-raw', 'adopted')
  await assert.rejects(
    db.query(`UPDATE proposal.proposal SET state = 'draft', opened = NULL, ended = NULL, motion = NULL, adopted = NULL WHERE id = 'p-raw'`),
    (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, /p-raw is adopted, and cannot become draft/)
      return true
    },
  )
})
