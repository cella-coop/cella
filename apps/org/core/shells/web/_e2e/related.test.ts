// A record's page shows at most four tabs, its owner's, and every other
// collection holding rows of it is a jump in the drawer's Related. On the
// built shell, every record page of Lanterne draws four tabs or fewer;
// then in every browser, light and dark, signed in as Julien: a person's
// page draws Overview, Membership, Work and Authority, each opening, and
// no Tasks, Expenses or Records tab; on a person's, a circle's and a
// project's page, in the circle holding its rows, Related counts each
// collection whose rows name it, the
// count the scenario reads itself in SQL; following the jump lands on
// that collection filtered to the record, the condition in the address,
// with as many rows in its header's count, or, where a tab of the record
// lists it, as a project's Tasks, on that tab. Lensed to one of the
// circles Julien's assigned tasks spread over, fewer than his whole, the
// person's page's Tasks jump counts only that circle's, the same reads
// permission a single count: never one the lens leaves him unable to
// see. Nothing is written. Under `cella test e2e --since` it opens only the
// record pages of the collections of the slices the diff reaches, and
// drives the browsers only where it reaches a slice it covers
// (`walk.ts`). Run by `cella test e2e related`.
// covers: core membership membership-task employment project project-task project-timesheet
// walks: collections

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Page } from 'playwright-core'
import { page as read, type Condition, type Source } from '@cella/org-db'
import { slices, source } from '#lib/server/slices.ts'
import { eachBrowser, serve, signIn } from './browser.ts'
import { Shell } from './serve.ts'
import * as walk from './walk.ts'

const julien = 'julien@lanterne.example'
const su = new pg.Client()
const shell = new Shell(su)
const app = new pg.Client({ user: 'cella_app' })

before(async () => {
  await su.connect()
  await app.connect()
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [julien])
})

after(async () => {
  await app.end()
  await su.end()
})

const rows = async (name: string, where: Condition[] = [], lens: string | null = null) => (await read(app, source(name, lens) as Source, { where })) as { id: string }[]

// The person with the most open tasks Julien reads, a circle holding
// projects, and the project holding the most tasks, and for each the
// circle Julien is put in to follow its jump, since a jump counts the
// rows of the circle he is in: the one holding most of the person's
// tasks, the circle itself, and the project's own.
async function records() {
  const one = async (sql: string) => (await app.query<{ id: string }>(sql)).rows[0]?.id ?? ''
  const person = await one(`SELECT member AS id FROM membership_task.assignment GROUP BY member ORDER BY count(*) DESC, member LIMIT 1`)
  const circle = await one(`SELECT circle AS id FROM project.project GROUP BY circle ORDER BY count(*) DESC, circle LIMIT 1`)
  const project = await one(`SELECT project AS id FROM project_task.filing GROUP BY project ORDER BY count(*) DESC, project LIMIT 1`)
  assert.ok(person && circle && project, 'Lanterne has a person with tasks, a circle with projects and a project with tasks')
  const most = await one(`SELECT t.circle AS id FROM membership_task.assignment a JOIN task.task t ON t.id = a.task WHERE a.member = '${person}' GROUP BY t.circle ORDER BY count(*) DESC, t.circle LIMIT 1`)
  const own = await one(`SELECT circle AS id FROM project.project WHERE id = '${project}'`)
  return { person, circle, project, most, own }
}

test('every record page of Lanterne draws four tabs or fewer', async () => {
  await shell.start('2026-10-24')
  try {
    const owned = slices.flatMap((s) => Object.entries(s.collections ?? {}).filter(([, c]) => c.item).map(([name]) => name)).filter((n) => walk.collection(n))
    const drawn = new Map<string, number>()
    for (const name of owned) {
      const first = (await rows(name))[0]
      if (!first) {
        continue
      }
      const { status, text } = await shell.page(`/${name}/${encodeURIComponent(first.id)}`, julien)
      assert.equal(status, 200, `${name}/${first.id} opens`)
      const nav = text.match(/<nav class="tabs[^"]*"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? ''
      const tabs = [...nav.matchAll(/<a\b/g)].length
      assert.ok(tabs <= 4, `${name}/${first.id} draws ${tabs} tabs`)
      drawn.set(name, tabs)
    }
    // People are the core's, walked whole alone.
    if (walk.whole) {
      assert.equal(drawn.get('people'), 4, 'a person\'s page draws its four')
    }
  } finally {
    await shell.stop()
  }
})

// The slices the browsers drive, as the covers line names them.
const driven = ['membership', 'membership-task', 'employment', 'project', 'project-task', 'project-timesheet'].some((s) => walk.slice(s))

eachBrowser((browserName, launch) => {
  test(`${browserName}: a person's four tabs open, and Related's jumps from a person, a circle and a project land filtered, light and dark`, { skip: !driven && 'the walk takes no slice it covers' }, async () => {
    const { person, circle, project, most, own } = await records()
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      for (const scheme of ['light', 'dark'] as const) {
        const at = `${browserName}, ${scheme}`
        const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
        await signIn(context, base, julien)
        const page = await context.newPage()
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
        const visit = async (path: string) => {
          await page.goto(`${base}${path}`)
          // Not `networkidle` alone: no browser promises a quiet network
          // within the window a test can wait. The Main navigation is
          // what every page this visits mounts.
          await page.getByRole('navigation', { name: 'Main' }).waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        }

        // A person's tabs, each opening on its own.
        const home = `/people/${encodeURIComponent(person)}`
        await visit(home)
        const nav = page.getByRole('navigation', { name: 'Person tabs' })
        assert.deepEqual((await nav.getByRole('link').allTextContents()).map((t) => t.trim()), ['Overview', 'Membership', 'Work', 'Authority'], `${at}: a person's tabs`)
        for (const [label, id] of [['Membership', 'membership'], ['Work', 'work'], ['Authority', 'authority'], ['Overview', '']] as const) {
          await nav.getByRole('link', { name: label, exact: true }).click()
          await page.waitForURL((u) => u.pathname === home && (u.searchParams.get('tab') ?? '') === id)
          // Not `networkidle` alone, as above; the tab marking itself
          // current is what this click needs.
          await nav.locator(`[aria-current="page"]`, { hasText: label }).waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          assert.equal((await nav.locator('[aria-current="page"]').textContent())?.trim(), label, `${at}: ${label} is the open tab`)
        }

        // Related's jumps: each count is what SQL reads of that collection
        // filtered to the record, and following it lands there, or on the
        // record's tab that lists it scoped to the record (`tab`).
        const jumps = async (path: string, want: string, key: string, id: string, lens: string, tab?: string) => {
          await context.addCookies([{ name: 'cella-lens', value: lens, url: base }])
          await visit(path)
          const related = page.locator('section.related')
          const link = related.locator('a.jump', { hasText: want })
          await link.first().waitFor()
          const where = [{ field: key, is: [id] }]
          const matched = await rows(want.toLowerCase(), where, lens)
          const count = matched.length
          assert.ok(count > 0, `${at}: ${path} has ${want}`)
          assert.equal((await link.locator('.count').textContent())?.trim(), String(count), `${at}: ${path}'s Related counts its ${want}`)
          await link.click()
          if (tab) {
            await page.waitForURL((u) => u.pathname === path && u.searchParams.get('tab') === tab)
            // Not `networkidle` alone, as above; the tab marking itself
            // current is what this jump needs.
            const tabs = page.locator('nav.tabs')
            await tabs.locator('[aria-current="page"]', { hasText: want }).waitFor()
            await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
            assert.equal((await tabs.locator('[aria-current="page"]').textContent())?.trim(), want, `${at}: ${want} opens the record's ${want} tab`)
            const noun = want.toLowerCase()
            const listed = await page.locator(`a[href^="/${noun}/"]`).evaluateAll((as, n) => as.map((a) => decodeURIComponent((a.getAttribute('href') ?? '').slice(n.length + 2))), noun)
            assert.deepEqual([...listed].sort(), matched.map((r) => r.id).sort(), `${at}: ${want}'s tab lists the ${id}'s ${want}, and none other`)
            return
          }
          await page.waitForURL((u) => u.pathname === `/${want.toLowerCase()}`)
          // Not `networkidle` alone, as above; the collection's own
          // count is what this jump needs.
          const header = page.locator('header.top .name .count')
          await header.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          assert.deepEqual(JSON.parse(new URL(page.url()).searchParams.get('where') ?? '[]'), where, `${at}: ${want} filtered to ${id}`)
          assert.equal((await header.textContent())?.trim(), String(count), `${at}: ${want} counts ${count} rows`)
        }
        await jumps(home, 'Tasks', 'assigned', person, most)
        await jumps(`/circles/${encodeURIComponent(circle)}`, 'Projects', 'circle', circle, circle)
        await jumps(`/projects/${encodeURIComponent(project)}`, 'Tasks', 'project_id', project, own, 'tasks')

        // Lensed to one circle, a reader who otherwise sees a jump's rows
        // over several sees only that one's: the person's page's Tasks
        // jump, for a circle Julien's assigned tasks spread over, holding
        // fewer than his whole, as the lensed read counts them, never his
        // whole however many a lens would otherwise hide.
        const assigned = [{ field: 'assigned', is: [person] }]
        const whole = await rows('tasks', assigned)
        // A working circle, never the assembly, so the narrower read is
        // one circle of those his tasks spread over.
        const spread = await su.query<{ circle: string; n: string }>(
          `SELECT t.circle, count(*) AS n FROM task.task t JOIN circle.circle c ON c.id = t.circle WHERE t.id = ANY($1) AND NOT c.assembly GROUP BY t.circle ORDER BY count(*) ASC`,
          [whole.map((r) => r.id)],
        )
        const narrower = spread.rows.find((r) => Number(r.n) < whole.length && Number(r.n) > 0)
        if (narrower) {
          const lensed = await rows('tasks', assigned, narrower.circle)
          assert.equal(lensed.length, Number(narrower.n), `${at}: the lensed read matches the fixture's own tally of ${narrower.circle}`)
          assert.ok(lensed.length < whole.length, `${at}: the lens leaves fewer of Julien's tasks than his whole`)
          await context.addCookies([{ name: 'cella-lens', value: narrower.circle, url: base }])
          await visit(home)
          const link = page.locator('section.related a.jump', { hasText: 'Tasks' })
          await link.first().waitFor()
          assert.equal((await link.locator('.count').textContent())?.trim(), String(lensed.length), `${at}: lensed to ${narrower.circle}, Related counts only its Tasks, not Julien's whole`)
          await context.addCookies([{ name: 'cella-lens', value: '', url: base }])
        }

        assert.deepEqual(errors, [], `${at}: no page error`)
        await context.close()
      }
    } finally {
      await browser.close()
      await stop()
    }
  })
})
