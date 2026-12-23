// The templates the motion feat generates, on a database holding the
// app's core, the motion and member feats and this graft: each of the
// eight its tables give carries only kinds `motion.carries` registers,
// installs only feats the build holds, and takes each default at the
// register's wording (`policy.takes_flaw`); and the founding refuses a
// template of another form than its own. Run by `cella test slice
// membership-motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import pg from 'pg'
import { templates } from '@cella/org-motion/models'

const db = new pg.Client()

// The build's catalogue as `cella migrate` writes it, read from the
// tree, since a slice's database holds only its own slices: each feat
// and the countries its `jurisdictions/` holds, none where it has none.
const feats = new URL('../../../feats/', import.meta.url)
const catalogue: templates.Feat[] = readdirSync(feats).sort().map((feat) => {
  const held = new URL(`${feat}/shared/models/jurisdictions/`, feats)
  const countries = existsSync(held) ? readdirSync(held).map((f) => f.replace(/\.ts$/, '').toUpperCase()).sort() : null
  return { feat, countries }
})

before(() => db.connect())
after(() => db.end())

const given = async (form: string) => ({
  defaults: (
    await db.query<templates.Default>(
      `SELECT key, kind, legal, friendly, protected FROM policy.default WHERE form = $1 ORDER BY n`,
      [form],
    )
  ).rows,
  catalogue,
})

const every = ['scop-sarl-fr', 'cta-es'].flatMap((form) =>
  ['small', 'medium'].flatMap((size) => ['later', 'now'].map((books) => ({ form, kind: 'worker', size, books }))),
)

test('each of the eight templates carries registered kinds, installs feats the build holds and takes each default as the register words it', async () => {
  const kinds = new Set((await db.query<{ kind: string }>(`SELECT kind FROM motion.carries`)).rows.map((r) => r.kind))
  const hashes = new Set<string>()
  for (const p of every) {
    const g = await given(p.form)
    const made = templates.generate(p, g)
    assert.ok('template' in made, `${JSON.stringify(p)}: ${'refused' in made ? made.refused.reason : ''}`)
    const t = made.template
    assert.equal(t.name, `${p.form}/worker/${p.size}/${p.books}@1`)
    assert.deepEqual(templates.generate(p, await given(p.form)), made, 'the same parameters give the same template')
    hashes.add(t.hash)
    assert.deepEqual(t.actions.map((a) => a.kind).filter((k) => !kinds.has(k)), [], t.name)
    const feats = new Set(g.catalogue.map((f) => f.feat))
    const installs = t.actions.filter((a) => a.kind === 'install-feat').flatMap((a) => String(a.args.feats).split(', '))
    assert.deepEqual(installs.filter((f) => !feats.has(f)), [], t.name)
    const policies = t.actions.filter((a) => a.kind === 'policy' && a.args.takes)
    assert.ok(policies.every((a) => String(a.args.takes).startsWith(`${p.form}:`)), t.name)
    // Every policy takes a default but coordination's arranging, a medium
    // coop's, which is worded as a mandate is.
    const own = t.actions.filter((a) => a.kind === 'policy' && !a.args.takes)
    assert.equal(own.length, p.size === 'medium' ? 1 : 0, t.name)
    for (const a of own) {
      const { rows } = await db.query<{ flaw: string | null }>(`SELECT policy.flaw($1, $2, NULL) AS flaw`, [a.args.kind, a.args.wording])
      assert.equal(rows[0].flaw, null, `${t.name}: ${a.args.wording}`)
    }
    for (const a of policies) {
      const { rows } = await db.query<{ flaw: string | null }>(`SELECT policy.takes_flaw($1, $2, $3, $4, $5) AS flaw`, [
        a.args.takes, a.args.kind, a.args.wording, a.args.friendly ?? null, a.args.protected ?? null,
      ])
      assert.equal(rows[0].flaw, null, `${t.name}: ${a.args.takes}`)
    }
    const human = policies.filter((a) => String(a.args.takes).includes(':human-only-'))
    assert.equal(human.length, 5, `${t.name} carries the five human-only rules`)
  }
  assert.equal(hashes.size, 8, 'each template hashes apart')
})

test('a template of books kept now refuses a form whose country a feat it installs holds no data for', async () => {
  const g = await given('scop-sarl-fr')
  const catalogue = g.catalogue.map((f) => (f.feat === 'account' ? { ...f, countries: ['ES'] } : f))
  const made = templates.generate({ form: 'scop-sarl-fr', kind: 'worker', size: 'small', books: 'now' }, { ...g, catalogue })
  assert.deepEqual(made, {
    refused: {
      reason: 'account holds no data for FR, the country of `scop-sarl-fr`, only for ES',
      fix: 'Add its jurisdictions/fr.ts, or generate the template with books kept later.',
    },
  })
})

test('the founding refuses a template whose parameters name another form than its own', async () => {
  const started = (form: string) => ({ version: 1, parameters: { form, kind: 'worker', size: 'small', books: 'later' }, hash: '0' })
  const founds = async (payload: object) => (await db.query<{ r: string | null }>(`SELECT membership_motion.founds($1) AS r`, [payload])).rows[0].r
  assert.equal(
    await founds({ form: 'scop-sarl-fr', template: started('cta-es'), motion: 'm-1' }),
    'the founding is of scop-sarl-fr, but the template it started from is of cta-es. Found it from a template of the form founded.',
  )
  assert.doesNotMatch(String(await founds({ form: 'scop-sarl-fr', template: started('scop-sarl-fr'), motion: 'm-1' })), /template/)
  assert.doesNotMatch(String(await founds({ form: 'scop-sarl-fr', template: null, motion: 'm-1' })), /template/)
})
