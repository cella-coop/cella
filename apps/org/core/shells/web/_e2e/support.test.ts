// Support by motion, end to end on a seeded Lanterne: coordination's
// passing motion, as its close, an effect in its transaction, grants
// Aide, at Helpdesk, an outside person the coop knows as a contact, the
// lead role in Tools until 20 November, so she holds what Tools' lead holds
// there, each of its mandates clamped to Tools' records, whatever its
// scope, so nothing over Web's; she sits in no circle and votes on nothing; her
// last day holds and the day it ends does not; and a later motion ends
// it, from its verdict, each carried by its motion's close alone: the
// grant sent again on its own, citing the motion that granted it, is
// refused, so an ended grant is never replayed. Support for an active member, in the assembly,
// past 30 days and an end of none held are refused at the proposal, each
// naming no person; for an agent, circle-person's own test refuses it. Run by `cella test e2e support`.

import { test as runTest } from 'node:test'
import { createStory } from './story.ts'
export const { before, after, test, story } = createStory()
import assert from 'node:assert/strict'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import { close, propose } from '@cella/org-graft-membership-motion/api'
import { grantSupport } from '@cella/org-graft-circle-person/api'
import { done, type Deps, single } from '@cella/org-db'
import * as contactApi from '@cella/org-contact/api'
import { reader, sign } from './lanterne.ts'
import { reacting } from '../src/lib/server/slices.ts'

// Motion's commands, each called with one item, answering its write's outcome.
const vote = single(motionApi.vote)
const add = single(contactApi.add)

const su = new pg.Client()
let app: pg.Client

const at = (name: string) => `${name}@lanterne.example`
const camille = at('camille')
const aide = 'aide@helpdesk.example'
const coordination = ['camille', 'hugo', 'julien', 'malik', 'yusuf'].map(at)

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

// Each write as the shell makes it, what reacts to it run in its
// transaction, so a close carries out what its motion decides.
const as = (actor: string): Deps => reacting({ db: reader(app, actor), actor, sign: sign(actor) })
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : '')
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}
// The powers a tenure of Tools' lead holds over a circle's records on a
// day, by the lead's mandates and Tools' own copy of the template's, each
// by its scope from Tools, and those Aide holds there.
const held = async (about: string, day: string) =>
  (await all<{ power: string }>(
    `SELECT DISTINCT power FROM circle.mandate m
     WHERE (m.grantee = circle.circle_role('tools', 'lead') OR (m.grantee = 'lead' AND NOT circle.templated(m.grantee, m.scope)))
       AND circle.covers(m.scope, 'tools', $1)
       AND (m."from" IS NULL OR m."from" <= $2) AND (m.until IS NULL OR m.until > $2) AND (m.revoked IS NULL OR m.revoked > $2)
     ORDER BY power`,
    [about, day],
  )).map((r) => r.power)
const holds = async (about: string, day: string) =>
  (await all<{ power: string }>(
    `SELECT DISTINCT m.power FROM circle.mandate m WHERE circle_person.may($1, m.power, NULL, $2, $3) ORDER BY m.power`,
    [aide, about, day],
  )).map((r) => r.power)

type Action = { kind: string; args: Record<string, string> }

// Coordination decides, every one of its seats consenting, and the
// motion is closed on its deadline, its close carrying what it decides
// in its transaction: the motion, and what its close carried, by op,
// each an effect whose entry cites the close's.
async function decided(title: string, actions: Action[], deadline: string) {
  const { motion } = settled(await propose({ circle: 'coordination', title, procedure: 'consent', deadline, body: '', actions }, as(camille)))
  for (const member of coordination) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
  await on(deadline)
  const closed = await close({ motion }, as(camille))
  assert.equal(closed.state, 'settled', reason(closed))
  const { entry, then } = done('motion:motion:close', closed)
  const carried = []
  for (const d of then) {
    const [cited] = d.entry ? await all<{ cause: string }>('SELECT cause FROM cella.log WHERE n = $1', [d.entry]) : []
    carried.push([d.op, d.state, cited?.cause === String(entry) ? 'cites the close' : (d.reason ?? 'cites no close')])
  }
  return { motion, carried }
}

before(async () => {
  await su.connect()
  await on('2026-10-24')
  // Aide comes in as a person contact of the coop's, the one write that
  // brings an outside person in today.
  settled(await add({ id: 'helpdesk-aide', kind: 'person', person: aide, name: 'Aide' }, as(camille)))
})

after(async () => {
  await app.end()
  await su.end()
})

test('support for an active member, in the assembly, past 30 days and an end of none held are refused at the proposal', async () => {
  const refused = async (actions: Action[]) => {
    const out = await propose({ circle: 'coordination', title: 'Support', procedure: 'consent', deadline: '2026-10-27', body: '', actions }, as(camille))
    assert.equal(out.state, 'refused')
    assert.doesNotMatch(reason(out), /@/, 'a refusal names no person')
    return reason(out)
  }
  const support = (args: Record<string, string>) => [{ kind: 'support', args: { circle: 'tools', member: aide, role: 'lead', organisation: 'Helpdesk', until: '2026-11-20', ...args } }]
  assert.match(await refused(support({ member: camille })), /the person named is an active member, who acts by their seats: support is for an outside person/)
  assert.match(await refused(support({ circle: 'ag', role: 'manager' })), /a motion of coordination does not decide about ag|support is never held in the assembly/)
  assert.match(await refused(support({ until: '2026-11-27' })), /support until 2026-11-27 holds past 2026-11-26, 30 days after 2026-10-27, the day it is granted/)
  assert.match(await refused([{ kind: 'end-support', args: { circle: 'tools', member: aide, role: 'lead' } }]), /the person named holds no support mandate as lead in tools on 2026-10-27: there is none to end/)
})

test('a motion grants Aide support as Tools\' lead until its end, no seat and no vote, and a later motion ends it', async () => {
  const lead = await held('tools', '2026-10-27')
  const beyond = await held('web', '2026-10-27')
  assert.ok(lead.includes('manage-project') && !beyond.includes('manage-project'), 'a lead manages its own circle\'s projects alone')
  assert.ok(lead.length, 'Tools\' lead holds powers there')
  assert.deepEqual(await holds('tools', '2026-10-24'), [])

  const granted = await decided('Helpdesk supports Tools', [{ kind: 'support', args: { circle: 'tools', member: aide, role: 'lead', organisation: 'Helpdesk', until: '2026-11-20' } }], '2026-10-27')
  assert.deepEqual(granted.carried, [['circle-person:support:grant', 'settled', 'cites the close']])
  assert.deepEqual(
    await all(`SELECT circle, person, role, organisation, to_char(granted, 'YYYY-MM-DD') AS granted, to_char(until, 'YYYY-MM-DD') AS until, revoked FROM circle_person.support_mandate`),
    [{ circle: 'tools', person: aide, role: 'lead', organisation: 'Helpdesk', granted: '2026-10-27', until: '2026-11-20', revoked: null }],
  )
  assert.deepEqual(await holds('tools', '2026-10-27'), lead, 'she holds what Tools\' lead holds there')
  assert.deepEqual(await holds('web', '2026-10-27'), [], 'and over Web\'s records nothing, whatever the role\'s scopes reach from Tools')
  assert.deepEqual(await holds('tools', '2026-11-19'), lead, 'her last day holds')
  assert.deepEqual(await holds('tools', '2026-11-20'), [], 'the day it ends does not')
  assert.equal((await all(`SELECT FROM circle.seated('tools', '2026-10-27') s WHERE s = $1`, [aide])).length, 0, 'she sits in no circle')

  assert.deepEqual(
    (await decided('Helpdesk is done', [{ kind: 'end-support', args: { circle: 'tools', member: aide, role: 'lead' } }], '2026-11-03')).carried,
    [['circle-person:support:end', 'settled', 'cites the close']],
  )
  assert.deepEqual(await holds('tools', '2026-11-02'), lead, 'it held the day before its end')
  assert.deepEqual(await holds('tools', '2026-11-03'), [], 'and holds nothing from it')

  // The grant sent again on its own, citing the motion that granted it,
  // as a crafted payload through the REST or the cli shell would: the
  // motion carries it out only in its close, so the ended grant stands
  // ended.
  const replayed = await single(grantSupport)(
    { circle: 'tools', person: aide, role: 'lead', organisation: 'Helpdesk', until: '2026-11-20', motion: granted.motion },
    as(camille),
  )
  assert.equal(replayed.state, 'refused')
  assert.match(reason(replayed), new RegExp(`motion ${granted.motion} carries out circle-person:support:grant only in its close`))
  assert.deepEqual(await holds('tools', '2026-11-03'), [], 'the replay grants nothing')
})

if (!process.env.CELLA_STORY) runTest('support story', async (t) => story((name, step) => t.test(name, step)))
