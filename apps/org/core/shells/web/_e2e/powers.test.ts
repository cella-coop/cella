// A person's powers, end to end on a seeded Lanterne, through the driver
// and the built shell: for every person and every power, the Powers tab
// lists a line exactly where `circle_person.may` grants it to a member, who
// reads the structure, or a legal mandate (`circle_person.lawful`) does,
// each read signed in as the person whose page it is, but that a
// non-member, who reads none of the structure, finds no mandate on their
// own tab, their legal mandates alone. Each line of the
// tab and of its Powers held is its own row, its id named once, since the
// kit's table keys rows by id: a role held for many records lists a line
// for each record, never one per pair of them. Camille's tab
// names the manager's tenure, 2024 to 2028, and its 20 000 € commit;
// Hugo's, Brand's lead, the lead's approve-expense within 1 000 € a
// month, its budget unchecked; and Inès's, read as herself, the law's
// mandates alone, her seats' mandates among the structure she reads
// none of, no member; and a non-member reading another's tab finds
// no mandate on it. Each mandate's line opens its page. Then, in every browser,
// light and dark, Camille's tab is opened and its commit's line clicked
// through; `SHOTS` names where its screenshots go. Run by `cella test e2e
// powers`.
// covers: membership

import { test as runTest } from 'node:test'
import { createStory } from './story.ts'
export const { before, after, test, unseeded, story } = createStory()
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import pg from 'pg'
import { seats } from '@cella/org-membership/api'
import { hydrated, inBrowsers, serve, signIn } from './browser.ts'
import { reader } from './lanterne.ts'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)
const shots = process.env.SHOTS ?? '.data/shots/powers'
const day = '2026-10-24'
let app: pg.Client

const camille = 'camille@lanterne.example'
const hugo = 'hugo@lanterne.example'
const ines = 'ines@lanterne.example'

const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
// A tab of a person's page, as text, its tags gone, read by whoever is
// signed in, the person themselves unless another is named.
const tab = async (member: string, by = member) => {
  const { status, text } = await shell.page(`/people/${member}?tab=authority`, by)
  assert.equal(status, 200)
  return { html: text, text: text.replace(/<[^>]+>/g, ' ').replace(/&#39;|&rsquo;|’/g, "'").replace(/\s+/g, ' ') }
}
const mandate = async (grantee: string, power: string) =>
  (await all<{ id: string }>(`SELECT id::text FROM circle.mandate WHERE grantee = $1 AND power = $2`, [grantee, power]))[0].id

before(async () => {
  await su.connect()
  await shell.start(day)
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
})

after(async () => {
  await shell.stop()
  await app.end()
  await su.end()
})

test('for every person and every power, their own tab lists a line exactly where a legal mandate grants it, or may for a member, who reads the structure, each line its own row', async () => {
  const people = (await all<{ address: string }>('SELECT address FROM person.person ORDER BY address')).map((p) => p.address)
  const powers = (await all<{ power: string }>('SELECT power FROM circle.mandate ORDER BY power')).map((p) => p.power)
  assert.ok(people.length >= 12 && powers.length > 30, `${people.length} people, ${powers.length} powers`)
  let lines = 0
  for (const person of people) {
    const listed = await seats.powers(reader(app, person), person)
    const member = (await reader(app, person).query<{ inside: boolean }>('SELECT circle.inside() AS inside')).rows[0].inside
    lines += listed.length
    const ids = (rows: { id: string }[]) => rows.map((r) => r.id).filter((id, i, list) => list.indexOf(id) !== i)
    assert.deepEqual(ids(listed), [], `${person}: each power's line is its own row`)
    assert.deepEqual(ids(await seats.held(reader(app, person), person)), [], `${person}: each mandate held is its own row`)
    const by = new Set(listed.map((p) => p.power))
    for (const power of powers) {
      // The structure, `may`, is read only as a member does (`circle.inside`,
      // the same row-level policies the tab itself reads under); a legal
      // mandate, `lawful`, every reader reads, member or not.
      const granted = (await all<{ g: boolean }>(
        'SELECT ($4 AND circle_person.may($1, $2, NULL, NULL, $3, $1)) OR EXISTS (SELECT FROM circle_person.lawful($1, $3) l WHERE l.power = $2) AS g',
        [person, power, day, member],
      ))[0].g
      assert.equal(by.has(power), granted, `${person} ${power}`)
    }
  }
  assert.ok(lines > 0)
})

test('Camille holds the commit as manager, by her tenure from 2024 to 2028, up to 20 000 € a write', async () => {
  const listed = await seats.powers(reader(app, camille), camille)
  const commit = listed.filter((p) => p.power === 'commit')
  assert.deepEqual(commit.map((p) => [p.role, p.circle, p.since, p.until, p.limit, p.scope]), [['manager', 'ag', '2024-06-20', '2028-06-20', 2_000_000, null]])
  const { html, text } = await tab(camille)
  for (const says of ['Powers', 'Commit', 'Manager in Assembly', '20 Jun 2024 – 20 Jun 2028', 'the whole org', 'member of Coordination', 'member of Assembly']) {
    assert.ok(text.includes(says), `Camille's tab says ${says}`)
  }
  assert.ok(html.includes(`href="/mandates/${await mandate('manager', 'commit')}"`), 'the commit\'s line opens its mandate')
})

test('Hugo, Brand\'s lead, approves expenses within 1 000 € a month, its budget shown and said unchecked, and runs Brand\'s projects alone', async () => {
  const listed = await seats.powers(reader(app, hugo), hugo)
  const expense = listed.filter((p) => p.power === 'approve-expense' && p.role === 'lead')
  assert.deepEqual(expense.map((p) => [p.circle, p.budget, p.per, p.limit]), [['brand', 100_000, 'month', null]])
  const projects = listed.filter((p) => p.power === 'manage-project')
  assert.deepEqual(projects.map((p) => [p.role, p.circle, p.scope]), [['lead', 'brand', 'own']])
  const { text } = await tab(hugo)
  for (const says of ['Approve expense', 'Circle lead in Brand', 'a month, unchecked', 'Brand, its own']) {
    assert.ok(text.includes(says), `Hugo's tab says ${says}`)
  }
})

test('Inès, no member, finds the law\'s mandates on her own tab, and none of the structure\'s, her seats\' mandates among it, which she reads none of', async () => {
  const listed = await seats.powers(reader(app, ines), ines)
  assert.ok((await all('SELECT FROM circle_person.holds($1, $2)', [ines, day])).length > 0, 'her seats hold mandates, by the structure, which she reads none of')
  assert.deepEqual(listed.filter((p) => p.mandate !== null), [], 'the structure is the members\', her seats\' mandates among it')
  assert.deepEqual([...new Set(listed.map((p) => p.law).filter((l) => l !== null))].sort(), ['Code de commerce art. L231-6', 'GDPR art. 16', 'GDPR art. 17'])
  assert.ok(listed.some((p) => p.power === 'keep-profile' && p.law === 'GDPR art. 16'))
  const { text } = await tab(ines)
  for (const says of ['Keep profile', 'the law, GDPR art. 16', 'their own']) {
    assert.ok(text.includes(says), `Inès's tab says ${says}`)
  }
  assert.ok(!text.includes('Log time'), 'she reads none of the structure, her seats\' mandate for it among it')
  assert.ok(!text.includes('member of Web') && !text.includes('Web, its own'), 'and her tab names no seat of hers')
})

test('Inès, no member, reading Camille\'s tab finds the law\'s mandates, the same every reader reads, and none of the structure\'s', async () => {
  const listed = await seats.powers(reader(app, ines), camille)
  assert.deepEqual(listed.filter((p) => p.mandate !== null), [], 'the driver gives her none of the structure, Camille\'s commit among it')
  assert.ok(listed.some((p) => p.power === 'keep-profile' && p.law === 'GDPR art. 16'), 'a legal mandate is every reader\'s to read, about anyone')
  const { text } = await tab(camille, ines)
  assert.ok(text.includes('the law, GDPR art. 16'), 'the tab says the law\'s mandates')
  assert.ok(!text.includes('Commit') && !text.includes('Manager in Assembly'), 'and none of the structure\'s')
})

unseeded('in every browser, light and dark, Camille\'s Powers tab opens and its commit\'s line leads to the mandate\'s chain', async () => {
  const commit = await mandate('manager', 'commit')
  await shell.stop()
  mkdirSync(shots, { recursive: true })
  await inBrowsers(async (engine, launch) => {
    const browser = await launch()
    const dev = await serve()
    try {
      for (const scheme of ['light', 'dark'] as const) {
        const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
        await signIn(context, dev.base, camille)
        const page = await context.newPage()
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        for (const [who, name] of [[camille, 'camille'], [hugo, 'hugo'], [ines, 'ines']]) {
          await page.goto(`${dev.base}/people/${encodeURIComponent(who)}?tab=authority`)
          // Not `networkidle` alone: no browser promises a quiet network
          // within the window a test can wait. Powers is what this visit
          // needs next, its count after it, not Powers held, which
          // shares the tab.
          const section = page.locator('section', { has: page.getByRole('heading', { name: /^Powers\s*\d*$/ }) })
          await section.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          // Hydrated before the next `goto` leaves it, as every visit is:
          // a page left before its script has run has its own loads, the
          // shell's modules among them, cut off as the document goes.
          await hydrated(page)
          assert.match((await section.textContent()) ?? '', /the law, GDPR art\. 16/, `${engine}, ${scheme}: ${name}'s tab lists their legal mandates`)
          await page.screenshot({ path: `${shots}/powers-${name}-${engine}-${scheme}.png`, fullPage: true })
        }
        await page.goto(`${dev.base}/people/${encodeURIComponent(camille)}?tab=authority`)
        // Not `networkidle` alone, as above; the mandate link is what
        // this visit needs next.
        const line = page.locator(`a[href="/mandates/${commit}"]`).first()
        await line.waitFor()
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        await hydrated(page)
        await line.scrollIntoViewIfNeeded()
        const chain = page.getByRole('complementary', { name: 'Chain', exact: true })
        await Promise.all([page.waitForURL(`${dev.base}/mandates/${commit}`), line.click()])
        await chain.waitFor()
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        assert.match((await chain.textContent()) ?? '', /this one/, `${engine}, ${scheme}: the commit's page draws its chain`)
        assert.deepEqual(errors, [], 'the page threw nothing')
        await context.close()
      }
    } finally {
      await browser.close()
      await dev.stop()
    }
  })
})

if (!process.env.CELLA_STORY) runTest('powers story', async (t) => story((name, step) => t.test(name, step)))
