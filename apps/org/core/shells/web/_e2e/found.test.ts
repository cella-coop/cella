// The founding page, in every browser, on scopes of their own whose logs
// are empty, as a demo's room copied from its unfounded template is: the
// scope's first page is the founding page, which offers the template of
// the form, kind, size and books chosen, grouped as its founding motion
// carries it. A small worker coop is founded as a SCOP SARL, one rule
// struck and one edited, and lands its first founder in its Inbox; a
// medium one is founded as a cooperativa de trabajo asociado keeping its
// books from the start, its coordination circle made beside the
// assembly. Each scope then holds the circles, policies and installs its
// template made, the struck rule left out and the edited one taking no
// default, and its sign-in page offers its founders. `SHOTS` names where
// its screenshots go. Run by `cella test e2e found`.
// covers: core membership-motion

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { Page } from 'playwright-core'
import { eachBrowser, hydrated, serveOn } from './browser.ts'
import { cella } from './cluster.ts'
import { choose } from './controls.ts'

const shots = process.env.SHOTS ?? '.data/shots/found'
const base = `${process.env.PGDATABASE ?? 'cella'}_found`
const made: string[] = []
const su = new pg.Client()

before(async () => {
  mkdirSync(shots, { recursive: true })
  cella(['db', 'reset', '--db', base])
  await su.connect()
})

after(async () => {
  for (const name of [...made, base]) {
    await su.query(`DROP DATABASE IF EXISTS ${su.escapeIdentifier(name)} WITH (FORCE)`)
  }
  await su.end()
})

// A fresh scope whose log is empty, its address and timezone set as the
// demo's unfounded template sets them.
async function fresh(name: string): Promise<pg.Client> {
  await su.query(`DROP DATABASE IF EXISTS ${su.escapeIdentifier(name)} WITH (FORCE)`)
  await su.query(`CREATE DATABASE ${su.escapeIdentifier(name)} TEMPLATE ${su.escapeIdentifier(base)}`)
  made.push(name)
  await su.query(`ALTER DATABASE ${su.escapeIdentifier(name)} SET cella.scope = 'new.example'`)
  await su.query(`ALTER DATABASE ${su.escapeIdentifier(name)} SET cella.timezone = 'Europe/Paris'`)
  const db = new pg.Client({ database: name })
  await db.connect()
  return db
}

const rows = async (db: pg.Client, sql: string) => (await db.query(sql)).rows

// Opens the scope's first page, which is its founding page, and waits for
// the template of the first choices it offers.
async function opened(page: Page, url: string) {
  await page.goto(`${url}/`)
  await page.waitForURL(`${url}/found`)
  await hydrated(page)
  await page.getByRole('heading', { level: 1, name: 'Found an organization' }).waitFor()
  await page.getByText(/^Template cta-es\/worker\/small\/later@1/).waitFor()
}

eachBrowser((name, launch) => {
  test(`${name}: a small worker coop is founded as a SCOP SARL from the founding page, one rule struck and one edited`, async () => {
    const db = await fresh(`${base}_${name}_small`)
    const { base: url, stop } = await serveOn(`${base}_${name}_small`)
    const browser = await launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1100, height: 1600 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await opened(page, url)
      await choose(page.getByRole('combobox', { name: 'Legal form' }), 'scop-sarl-fr')
      await page.getByText(/^Template scop-sarl-fr\/worker\/small\/later@1/).waitFor()
      const template = page.getByRole('region', { name: 'The founding motion' })
      for (const group of ['Procedures', 'Mandates', 'Rights', 'Rules', 'Features installed']) {
        await template.getByRole('region', { name: group }).waitFor()
      }
      assert.equal(await template.getByRole('region', { name: 'Circles' }).count(), 0, 'a small coop makes no circle beside its assembly')
      await page.screenshot({ path: `${shots}/found-small-chosen-${name}.png`, fullPage: true })

      // Strike the rule on who votes, and edit the reserves rule.
      const rules = template.getByRole('region', { name: 'Rules' })
      await rules.getByRole('checkbox', { name: /^Keep: Only a person, never an agent, votes/ }).click()
      const reserves = rules.locator('.act', { hasText: /reserve/i }).first()
      await reserves.getByRole('button', { name: 'Edit' }).click()
      const wording = rules.getByRole('textbox', { name: 'Wording' })
      await wording.fill(`${await wording.inputValue()} The founders review it each year.`)
      await reserves.getByRole('button', { name: 'Done' }).click()
      await rules.getByText('(edited)').waitFor()
      await page.screenshot({ path: `${shots}/found-small-edited-${name}.png`, fullPage: true })

      await page.getByRole('button', { name: 'Found the org' }).click()
      await page.waitForURL(`${url}/inbox`, { timeout: 30_000 })
      await hydrated(page)
      await page.screenshot({ path: `${shots}/found-small-inbox-${name}.png`, fullPage: true })

      const [entry] = await rows(db, `SELECT op, actor, form -> 'template' -> 'parameters' AS parameters FROM cella.log WHERE n = 1`)
      assert.deepEqual(entry, { op: 'membership-motion:scope:found', actor: 'ines@new.example', parameters: { form: 'scop-sarl-fr', kind: 'worker', size: 'small', books: 'later' } })
      assert.deepEqual(await rows(db, `SELECT id, procedure FROM circle.circle ORDER BY id`), [{ id: 'ag', procedure: 'consent' }])
      const policies = await rows(db, `SELECT p.takes FROM policy.policy p`)
      assert.ok(!policies.some((p) => p.takes === 'scop-sarl-fr:human-only-votes'), 'the struck rule is not adopted')
      assert.equal(policies.filter((p) => p.takes === null).length, 1, 'the edited rule takes no default')
      const installs = (await rows(db, `SELECT feat FROM circle.installed_feat ORDER BY feat`)).map((r) => r.feat)
      assert.deepEqual(installs, ['document', 'meeting', 'project', 'report', 'task', 'timesheet'])
      assert.deepEqual((await rows(db, `SELECT address FROM person.person ORDER BY address`)).map((r) => r.address), ['ines@new.example', 'theo@new.example'])
      assert.deepEqual(errors, [], 'the pages threw nothing')
      await context.close()
    } finally {
      await db.end()
      await browser.close()
      await stop()
    }
  })

  test(`${name}: a medium worker coop is founded as a cooperativa de trabajo asociado keeping its books, its coordination circle beside the assembly`, async () => {
    const db = await fresh(`${base}_${name}_medium`)
    const { base: url, stop } = await serveOn(`${base}_${name}_medium`)
    const browser = await launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1100, height: 1600 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await opened(page, url)
      await choose(page.getByRole('combobox', { name: 'Legal form' }), 'cta-es')
      await choose(page.getByRole('combobox', { name: 'Size' }), 'medium')
      await choose(page.getByRole('combobox', { name: 'Keep the books in cella' }), 'now')
      await page.getByText(/^Template cta-es\/worker\/medium\/now@1/).waitFor()
      const template = page.getByRole('region', { name: 'The founding motion' })
      await template.getByRole('region', { name: 'Circles' }).getByText(/^Coordination: /).waitFor()
      await template.getByRole('region', { name: 'How the assembly decides' }).getByText('The assembly decides by majority').waitFor()
      await page.screenshot({ path: `${shots}/found-medium-chosen-${name}.png`, fullPage: true })

      await page.getByRole('button', { name: 'Found the org' }).click()
      await page.waitForURL(`${url}/inbox`, { timeout: 30_000 })
      await hydrated(page)
      await page.screenshot({ path: `${shots}/found-medium-inbox-${name}.png`, fullPage: true })

      assert.deepEqual(await rows(db, `SELECT id, procedure FROM circle.circle ORDER BY id`), [
        { id: 'ag', procedure: 'majority' },
        { id: 'coordination', procedure: 'consent' },
      ])
      assert.equal((await rows(db, `SELECT FROM circle.member WHERE circle = 'coordination'`)).length, 2, 'both founders sit in coordination')
      assert.deepEqual(await rows(db, `SELECT power FROM circle.mandate WHERE grantee = 'coordination'`), [{ power: 'arrange-features' }])
      const installs = (await rows(db, `SELECT feat FROM circle.installed_feat ORDER BY feat`)).map((r) => r.feat)
      assert.ok(['account', 'employment', 'payslip', 'expense', 'timesheet'].every((f) => installs.includes(f)), installs.join(', '))
      assert.ok((await rows(db, `SELECT takes FROM policy.policy`)).every((p) => p.takes === null || String(p.takes).startsWith('cta-es:')))

      // Signed out, the scope's sign-in page offers its founders, and its
      // founding page is passed by.
      await context.clearCookies({ name: 'cella-session' })
      await page.goto(`${url}/found`)
      await page.waitForURL(`${url}/sign-in`)
      await hydrated(page)
      await page.getByTitle('theo@new.example').waitFor()
      assert.deepEqual(errors, [], 'the pages threw nothing')
      await context.close()
    } finally {
      await db.end()
      await browser.close()
      await stop()
    }
  })
})
