// The template generator alone, over defaults and a catalogue given as
// data: what each parameter adds, in order; the name and the hash, the
// same on every run and apart for a list that differs; and each
// refusal, naming what is offered. Membership-motion's slice test holds
// the eight templates to the database. Run by `cella test slice motion`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { templates } from '../shared/models/index.ts'

const defaults: templates.Default[] = [
  { key: 'consent', kind: 'procedure', legal: 'By {procedure: consent}, a motion is decided by {method: consent}, with a quorum of {quorum: none}', friendly: 'A motion passes if no one objects.', protected: null },
  { key: 'adopt-policy', kind: 'mandate', legal: 'The {circle: ag} circle holds {power: adopt-policy}, to adopt policies, by motion', friendly: null, protected: 'extraordinary' },
  { key: 'open-books', kind: 'mandate', legal: "The members of the {members: ag} circle hold {power: read}, to read every circle's records", friendly: null, protected: null },
]
const catalogue: templates.Feat[] = ['proposal', 'meeting', 'document', 'report', 'project', 'task', 'timesheet', 'bill', 'returns', 'invoice', 'contact', 'employment', 'payslip', 'expense']
  .map((feat) => ({ feat, countries: null as string[] | null }))
  .concat([{ feat: 'account', countries: ['ES', 'FR'] }, { feat: 'transaction', countries: ['ES', 'FR'] }])

const small = { form: 'scop-sarl-fr', kind: 'worker', size: 'small', books: 'later' }

const made = (p: templates.Parameters) => {
  const m = templates.generate(p, { defaults, catalogue })
  assert.ok('template' in m, 'refused' in m ? m.refused.reason : '')
  return m.template
}

test('a small worker coop keeping its books later takes every default but coordination\'s and installs governance, office and operations', () => {
  const t = made(small)
  assert.equal(t.name, 'scop-sarl-fr/worker/small/later@1')
  assert.deepEqual({ version: t.version, parameters: t.parameters }, { version: 1, parameters: small })
  assert.deepEqual(t.actions, [
    { kind: 'policy', args: { kind: 'procedure', wording: defaults[0].legal, friendly: 'A motion passes if no one objects.', takes: 'scop-sarl-fr:consent' } },
    { kind: 'policy', args: { kind: 'mandate', wording: defaults[1].legal, protected: 'extraordinary', takes: 'scop-sarl-fr:adopt-policy' } },
    { kind: 'policy', args: { kind: 'mandate', wording: defaults[2].legal, takes: 'scop-sarl-fr:open-books' } },
    { kind: 'install-feat', args: { feats: 'meeting, document, report, project, task, timesheet' } },
  ])
})

test('a medium coop keeping its books now makes coordination first, which arranges its own features, decides at the root by majority and installs the books', () => {
  const t = made({ ...small, size: 'medium', books: 'now' })
  assert.equal(t.name, 'scop-sarl-fr/worker/medium/now@1')
  assert.deepEqual(t.actions[0], { kind: 'circle', args: { id: 'coordination', name: 'Coordination', purpose: 'Coordinates the working circles between assemblies' } })
  assert.deepEqual(t.actions.filter((a) => a.kind === 'policy').map((a) => a.args.takes), [
    'scop-sarl-fr:consent', 'scop-sarl-fr:adopt-policy', 'scop-sarl-fr:open-books', undefined,
  ])
  assert.deepEqual(t.actions.at(-3), { kind: 'policy', args: { kind: 'mandate', wording: 'The {circle: coordination} circle holds {power: arrange-features}, to arrange the features of its {scope: own} circle, by motion' } })
  assert.deepEqual(t.actions.slice(-2), [
    { kind: 'amend-circle', args: { circle: 'ag', procedure: 'majority' } },
    { kind: 'install-feat', args: { feats: 'meeting, document, report, project, task, timesheet, account, transaction, bill, returns, invoice, contact, employment, payslip, expense' } },
  ])
})

test('the hash is the BLAKE3 of the actions as canonical JSON: the same on every run, apart for another list', () => {
  const t = made(small)
  assert.equal(t.hash, made(small).hash)
  assert.match(t.hash, /^[0-9a-f]{64}$/)
  assert.equal(t.hash, templates.hash(t.actions.map((a) => ({ args: Object.fromEntries(Object.entries(a.args).reverse()), kind: a.kind }))), 'key order is canonical')
  assert.notEqual(t.hash, made({ ...small, size: 'medium' }).hash)
  assert.notEqual(t.hash, made({ ...small, form: 'cta-es' }).hash)
})

test('the generator refuses what it lacks, naming what is offered', () => {
  const refused = (p: Partial<templates.Parameters>, given = { defaults, catalogue }) => {
    const m = templates.generate({ ...small, ...p }, given)
    return 'refused' in m ? m.refused : null
  }
  assert.deepEqual(refused({ form: 'it-coop' }), { reason: '`it-coop` is no form cella offers: it offers `cta-es`, `scop-sarl-fr`', fix: 'Choose a form cella offers.' })
  assert.deepEqual(refused({ kind: 'association' }), { reason: '`association` is no kind `scop-sarl-fr` admits: it admits `worker`', fix: 'Choose a kind the form admits.' })
  assert.deepEqual(refused({ size: 'large' }), { reason: '`large` is no size a template takes: it takes `small`, `medium`', fix: 'Choose one of those sizes.' })
  assert.deepEqual(refused({ books: 'never' }), { reason: '`never` is no books value a template takes: it takes `later`, `now`', fix: 'Choose one of those.' })
  assert.deepEqual(refused({ books: 'now' }, { defaults, catalogue: catalogue.map((f) => (f.feat === 'account' ? { ...f, countries: ['ES'] } : f)) }), {
    reason: 'account holds no data for FR, the country of `scop-sarl-fr`, only for ES',
    fix: 'Add its jurisdictions/fr.ts, or generate the template with books kept later.',
  })
  assert.deepEqual(refused({}, { defaults: [], catalogue }), { reason: '`scop-sarl-fr` offers no default this database holds', fix: 'Generate it on a database its migrations made.' })
})

test('expanded against a coop, a template drops what is in force, replaces a default held at another wording and installs only what is missing', () => {
  const t = made({ ...small, size: 'medium', books: 'now' })
  const coop: templates.Coop = {
    form: 'scop-sarl-fr',
    policies: [
      { id: 'm-2026-001/1', legal: defaults[0].legal, protected: null, takes: 'scop-sarl-fr:consent' },
      { id: 'm-2026-001/2', legal: 'The {circle: ag} circle holds {power: adopt-policy}, to adopt policies, by vote', protected: 'extraordinary', takes: 'scop-sarl-fr:adopt-policy' },
    ],
    circles: [
      { id: 'ag', procedure: 'consent' },
      { id: 'coordination', procedure: 'consent' },
    ],
    installed: ['circle', 'motion', 'meeting', 'document', 'report', 'project', 'task', 'timesheet', 'account'],
  }
  const e = templates.expand(t, coop)
  assert.ok('template' in e)
  assert.equal(e.template.name, t.name)
  assert.deepEqual(e.template.actions, [
    { kind: 'policy', args: { ...t.actions[2].args, replaces: 'm-2026-001/2' } },
    t.actions[3],
    t.actions[4],
    { kind: 'amend-circle', args: { circle: 'ag', procedure: 'majority' } },
    { kind: 'install-feat', args: { feats: 'transaction, bill, returns, invoice, contact, employment, payslip, expense' } },
  ])
  assert.equal(e.template.hash, templates.hash(e.template.actions), 'its hash is the expansion\'s')
  assert.notEqual(e.template.hash, t.hash)
  const all = templates.expand(t, { ...coop, policies: [], circles: [{ id: 'ag', procedure: 'majority' }, { id: 'coordination', procedure: 'consent' }], installed: catalogue.map((f) => f.feat) })
  assert.ok('template' in all)
  assert.deepEqual(
    all.template.actions.map((a) => a.kind),
    ['policy', 'policy', 'policy', 'policy'],
    'a coop holding the circles, the procedure and every feat is offered the policies alone',
  )
})

test('a template is refused for a coop its founding names another form of, naming that form, whatever defaults its policies take', () => {
  const refused = (coop: Omit<templates.Coop, 'circles' | 'installed'>) => {
    const e = templates.expand(made(small), { ...coop, circles: [], installed: [] })
    assert.ok('refused' in e)
    return e.refused
  }
  const named = { reason: "`scop-sarl-fr` is not this coop's form: its founding names `cta-es`", fix: 'Generate the template of `cta-es`.' }
  assert.deepEqual(refused({ form: 'cta-es', policies: [] }), named, 'a coop that ended every default keeps its form')
  assert.deepEqual(
    refused({ form: 'cta-es', policies: [{ id: 'm-2026-001/1', legal: 'x', protected: null, takes: 'cta-es:consent' }, { id: 'm-2026-002/1', legal: 'y', protected: null, takes: 'scop-sarl-fr:consent' }] }),
    named,
    'a default of the requested form among its policies lets no other form in',
  )
  assert.deepEqual(refused({ form: null, policies: [] }), { reason: "the coop's log holds no founding naming its form", fix: 'Found it from the template instead.' })
})
