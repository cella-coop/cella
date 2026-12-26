// Each of the eight templates the motion feat's generator makes, founded
// end to end on a fresh scope of its own: a database migrated and empty,
// founded by two founders from the template of its form, kind, size and
// books, its founding motion carrying the template's actions as
// generated. Each founding settles as the log's first entry, naming the
// template's version, parameters and hash; the root decides by the
// procedure its size asks, a medium coop's coordination circle is made
// beside it with both founders seated and the mandate to arrange its own
// features, the installs are those the template names, and every policy
// takes a default of the form but coordination's mandate. Each log folds
// into a fresh database that matches it, row for row. Run by `cella test
// e2e templates`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Founding } from '@cella/org-graft-membership-motion/api'
import { cella } from './cluster.ts'
import { folded, unfold } from './fold.ts'

const base = `${process.env.PGDATABASE ?? 'cella'}_templates`
const founders = [
  { address: 'ines@atelier.example', name: 'Inès Laurent', label: 'laptop' },
  { address: 'theo@atelier.example', name: 'Théo Garnier', label: 'laptop' },
]
const day = '2026-10-01'
const scopes = {
  'scop-sarl-fr': { address: 'atelier.example', name: 'Atelier', legal_name: 'Atelier SCOP SARL', legal_form: 'scop-sarl-fr', timezone: 'Europe/Paris' },
  'cta-es': { address: 'taller.example', name: 'Taller', legal_name: 'Taller S. Coop.', legal_form: 'cta-es', timezone: 'Europe/Madrid' },
} as const

const tools = new URL('../../../../../../tools/seed/', import.meta.url).href
const seeded = (await import(`${tools}founding.mjs`)) as {
  templated: (db: pg.Client, of: Record<string, unknown>) => Promise<Founding & { template: { version: number; hash: string } }>
  found: (db: pg.Client, terms: Founding, at: Record<string, unknown>) => Promise<{ outcome: { state: string; entry?: number; reason?: string } }>
}

const every = (['scop-sarl-fr', 'cta-es'] as const).flatMap((form) =>
  ['small', 'medium'].flatMap((size) => ['later', 'now'].map((books) => ({ form, kind: 'worker', size, books }))),
)

const su = new pg.Client()

before(async () => {
  cella(['db', 'reset', '--db', base])
  await su.connect()
})

after(async () => {
  for (const p of every) {
    await su.query(`DROP DATABASE IF EXISTS ${su.escapeIdentifier(`${base}_${p.form}_${p.size}_${p.books}`.replaceAll('-', '_'))} WITH (FORCE)`)
  }
  await su.query(`DROP DATABASE IF EXISTS ${su.escapeIdentifier(base)} WITH (FORCE)`)
  await su.end()
})

for (const p of every) {
  test(`a ${p.size} worker coop as a ${p.form}, its books kept ${p.books}, is founded from its template and folds row for row`, async () => {
    const name = `${base}_${p.form}_${p.size}_${p.books}`.replaceAll('-', '_')
    await su.query(`CREATE DATABASE ${su.escapeIdentifier(name)} TEMPLATE ${su.escapeIdentifier(base)}`)
    const db = new pg.Client({ database: name })
    await db.connect()
    try {
      const scope = scopes[p.form]
      const terms = await seeded.templated(db, { scope, founders, day, parameters: { kind: p.kind, size: p.size, books: p.books }, from: 'templates' })
      const { outcome } = await seeded.found(db, terms, { scope, founders, day })
      assert.equal(outcome.state, 'settled', outcome.reason)
      const rows = async (sql: string) => (await db.query(sql)).rows
      const [entry] = await rows(`SELECT form -> 'template' AS template FROM cella.log WHERE n = 1`)
      assert.deepEqual(entry.template, { version: 1, parameters: { form: p.form, kind: p.kind, size: p.size, books: p.books }, hash: terms.template.hash })
      const medium = p.size === 'medium'
      assert.deepEqual(await rows(`SELECT id, procedure FROM circle.circle WHERE assembly`), [{ id: 'ag', procedure: medium ? 'majority' : 'consent' }])
      assert.deepEqual(
        await rows(`SELECT c.id, count(m.*)::int AS seats FROM circle.circle c LEFT JOIN circle.member m ON m.circle = c.id WHERE NOT c.assembly GROUP BY c.id`),
        medium ? [{ id: 'coordination', seats: 2 }] : [],
      )
      const installs = (await rows(`SELECT feat FROM circle.installed_feat WHERE retired IS NULL ORDER BY feat`)).map((r) => r.feat)
      assert.ok(installs.includes('timesheet') && installs.includes('meeting'), installs.join(', '))
      assert.equal(installs.includes('account'), p.books === 'now', installs.join(', '))
      const own = await rows(`SELECT id FROM policy.policy WHERE takes IS NULL`)
      assert.equal(own.length, medium ? 1 : 0)
      assert.deepEqual(
        await rows(`SELECT power FROM circle.mandate WHERE grantee = 'coordination'`),
        medium ? [{ power: 'arrange-features' }] : [],
      )
      assert.ok((await rows(`SELECT FROM circle.human_only`)).length > 0, 'the human-only rules hold')
      assert.match(folded(name), /matches .* row for row/)
    } finally {
      await db.end()
      await unfold(name)
    }
  })
}
