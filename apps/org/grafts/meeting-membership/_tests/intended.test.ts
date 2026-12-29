// What meeting-membership's attendance on a meeting's page shows at once
// as its forms' writes leave it (architecture/code.md, "Immediate intent"):
// `intended` makes the event Mark myself's or Record's command would log
// and evolves the mark shown by it, the same `evolve` replay equality
// holds equal to the folds: the member marked so, the last mark winning,
// and the quorum's seated members present counted again; the read itself
// is untouched, for a refused write to return to; a member off the roll,
// a status none of present, excused or absent, and any other write it
// predicts none of. Run by `cella test slice meeting-membership`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended } from '../shared/models/evolve.ts'
import type { OnMeeting } from '../shared/models/roll.ts'

const ines = { id: 'ines@intended.example', member: 'ines@intended.example', name: 'Inès', seated: true, status: null }
const lea = { id: 'lea@intended.example', member: 'lea@intended.example', name: 'Léa', seated: true, status: 'present' as const }
const tom = { id: 'tom@intended.example', member: 'tom@intended.example', name: 'Tom', seated: false, status: 'present' as const }
const meeting: OnMeeting = Object.freeze({
  roll: [ines, lea, tom],
  quorum: { seats: 2, present: 1, needed: 2 },
  open: true,
  actor: 'ines@intended.example',
  keeps: true,
})
const by = { actor: 'ines@intended.example', day: '2041-02-01' }

test('marking oneself present shows the mark and the quorum met at once, the read kept for a refusal', () => {
  const marked = intended('attend', meeting, { ...by, fields: { status: 'present' } })
  assert.deepEqual(marked?.roll, [{ ...ines, status: 'present' }, lea, tom])
  assert.deepEqual(marked?.quorum, { seats: 2, present: 2, needed: 2 })
  assert.equal(meeting.roll[0].status, null)
  assert.equal(meeting.quorum.present, 1)
})

test('recording a member replaces their mark, the last winning, and a guest counts toward no seat', () => {
  const excused = intended('record', meeting, { ...by, fields: { member: 'lea@intended.example', status: 'excused' } })
  assert.deepEqual(excused?.roll, [ines, { ...lea, status: 'excused' }, tom])
  assert.equal(excused?.quorum.present, 0)
  assert.equal(intended('record', meeting, { ...by, fields: { member: 'tom@intended.example', status: 'absent' } })?.quorum.present, 1)
  // Whoever records, the browser predicts; whether they keep the minutes
  // is the rules' and the guards'.
  assert.equal(intended('record', meeting, { actor: 'hugo@intended.example', day: by.day, fields: { member: 'ines@intended.example', status: 'absent' } })?.roll[0].status, 'absent')
})

test('a member off the roll, a status that is none, no meeting read, and any other write, predict none', () => {
  assert.equal(intended('attend', { ...meeting, actor: 'hugo@intended.example' }, { ...by, fields: { status: 'present' } }), null)
  assert.equal(intended('record', meeting, { ...by, fields: { member: 'hugo@intended.example', status: 'present' } }), null)
  assert.equal(intended('attend', meeting, { ...by, fields: { status: 'late' } }), null)
  assert.equal(intended('attend', null, { ...by, fields: { status: 'present' } }), null)
  for (const action of ['hold', 'cancel', 'table', 'minute']) {
    assert.equal(intended(action, meeting, { ...by, fields: { member: 'ines@intended.example', status: 'present' } }), null, action)
  }
})
