// The tabs check: a record's page declares at most four tabs, which the
// slice owning its collection chooses; an extension places its blocks in
// them, and declares none of its own.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { problems } from '../tabs.mjs'

const owner = (tabs) => ({
  file: 'apps/org/core/feats/person/src/app/index.ts',
  text: `import type { App } from '@cella/org-ui'
import Devices from './blocks/Devices.svelte'
export const app: App = {
  name: 'person',
  collections: {
    people: {
      view: { title: 'People', columns: [] },
      page: {
        eyebrow: 'Person',
        title: (p) => p.name,
        tabs: [${tabs.map((t) => `{ id: '${t}', label: '${t}' }`).join(', ')}],
        blocks: [{ tab: 'authority', block: Devices }],
      },
    },
  },
}
`,
})

const extension = (page) => ({
  file: 'apps/org/grafts/membership-task/client/api/views/index.ts',
  text: `import { extend, mounted } from '@cella/org-ui'
import { tasks } from '@cella/org-task/bindings'
import { people } from '@cella/org-person/bindings'
import Doing from './blocks/Doing.svelte'
export const app = mounted('membership-task', [], [
  extend(tasks, { columns: [] }),
  extend(people, {
    page: ${page},
  }),
])
`,
})

const four = ['overview', 'membership', 'work', 'authority']

test('a page of four tabs its owner declares, its extensions placing blocks in them, passes', () => {
  assert.deepEqual(problems([owner(four), extension(`{ blocks: [{ tab: 'work', block: Doing }] }`)]), [])
})

test('a page declaring a fifth tab is refused by name', () => {
  const [p, ...rest] = problems([owner([...four, 'devices'])])
  assert.deepEqual(rest, [])
  assert.match(p, /person's people page declares 5 tabs \(overview, membership, work, authority, devices\); a record's page shows at most 4/)
  assert.match(p, /leave every other extender to Related/)
})

test('an extension placing a block in a tab of its own is refused by name', () => {
  const found = problems([owner(four), extension(`{ tabs: [{ id: 'tasks', label: 'Tasks' }], blocks: [{ tab: 'tasks', block: Doing }] }`)])
  assert.equal(found.length, 2)
  assert.match(found[0], /membership-task adds a tab of its own to the people page; the page's owner, person, chooses its tabs/)
  assert.match(found[1], /membership-task places a block in the people page's tab tasks, which its owner, person, does not name \(overview, membership, work, authority\)/)
  assert.match(found[1], /or leave its collection a jump in Related/)
})

test('the extensions a slice exports beside its views are read as an App literal\'s', () => {
  const beside = (tab) => ({
    file: 'apps/org/feats/membership/client/api/views/index.ts',
    text: `export const views = Object.freeze([])
export const extensions = [extend(people, { page: { blocks: [{ tab: '${tab}', block: Doing }] } })]
`,
  })
  assert.deepEqual(problems([owner(four), beside('membership')]), [])
  assert.match(problems([owner(four), beside('tasks')])[0], /membership places a block in the people page's tab tasks, which its owner, person, does not name/)
})

test('a block mapped into a tab is read as placed there', () => {
  const mapped = extension(`{ blocks: [Doing].map((block) => ({ tab: 'tasks', block })) }`)
  assert.match(problems([owner(four), mapped])[0], /places a block in the people page's tab tasks/)
})

test("an owner's block in a tab its page does not declare is refused", () => {
  assert.match(problems([owner(['overview', 'membership'])])[0], /person places a block of the people page in the tab authority, which the page does not declare/)
})

test('tabs the check cannot read are refused', () => {
  const computed = { ...owner(four), text: owner(four).text.replace(/tabs: \[[^\]]*\]/, 'tabs: declared') }
  assert.match(problems([computed])[0], /declares its tabs other than as a list of its tabs. handles, `\[<tabs>\.<id>, …\]`/)
})

// A page by core's spec: `page(<handle>, { … })` of a collection the
// module declares by `collection('<name>', …)`.
const specced = (tabs) => ({
  file: 'apps/org/feats/expense/client/api/views/index.ts',
  text: `import { collection, page } from '@cella/org-ui'
import Claim from '../../components/Claim.svelte'
const expenses = collection('expenses', { title: 'Expenses', columns: [] })
const expensePage = page(expenses, {
  eyebrow: 'Expense',
  title: (e) => e.label,
  tabs: [${tabs.map((t) => `{ id: '${t}', label: '${t}' }`).join(', ')}],
  blocks: [{ tab: 'receipts', block: Claim }],
})
export const views = [expenses, expensePage]
`,
})

test("a page declared by core's spec is read as its collection's, its tabs held as an App literal's", () => {
  assert.deepEqual(problems([specced(['overview', 'receipts'])]), [])
  assert.match(problems([specced(['overview', 'receipts', 'postings', 'notes', 'more'])])[0], /expense's expenses page declares 5 tabs/)
  assert.match(problems([specced(['overview'])])[0], /expense places a block of the expenses page in the tab receipts, which the page does not declare/)
})

test("an extension names its collection by the handle it imports, read by the name its owner binds it to", () => {
  const owned = {
    file: 'apps/org/core/feats/person/client/api/views/index.ts',
    text: `import { collection, page } from '@cella/org-ui'
const folk = collection('people', { title: 'People', columns: [] })
const personPage = page(folk, { eyebrow: 'Person', tabs: [{ id: 'overview', label: 'Overview' }, { id: 'work', label: 'Work' }] })
export const views = [folk, personPage]
`,
  }
  const aliased = (tab) => ({
    file: 'apps/org/grafts/membership-task/client/api/views/index.ts',
    text: `import { extend, mounted } from '@cella/org-ui'
import { folk as them } from '@cella/org-person/bindings'
export const app = mounted('membership-task', [], [extend(them, { page: { blocks: [{ tab: '${tab}', block: Doing }] } })])
`,
  })
  assert.deepEqual(problems([owned, aliased('work')]), [])
  assert.match(problems([owned, aliased('tasks')])[0], /membership-task places a block in the people page's tab tasks, which its owner, person, does not name \(overview, work\)/)
})

test("a page of a handle its module imports from its own views is read as the owner's", () => {
  const handle = {
    file: 'apps/org/feats/meeting/client/api/views/meetings.ts',
    text: `import { collection } from '@cella/org-ui'\nexport const meetings = collection('meetings', { title: 'Meetings', columns: [] })\n`,
  }
  const owning = (tabs) => ({
    file: 'apps/org/feats/meeting/client/api/views/index.ts',
    text: `import { page } from '@cella/org-ui'
import { meetings } from './meetings.ts'
const meetingPage = page(meetings, { eyebrow: 'Meeting', tabs: [${tabs.map((t) => `{ id: '${t}', label: '${t}' }`).join(', ')}] })
export const views = [meetings, meetingPage]
`,
  })
  const part = {
    file: 'apps/org/feats/meeting/client/api/views/circles.ts',
    text: `import { extend, mounted } from '@cella/org-ui'
import { meetings } from './meetings.ts'
export const app = mounted('meeting/circles', [], [extend(meetings, { page: { blocks: [{ tab: 'agenda', block: Doing }] } })])
`,
  }
  assert.deepEqual(problems([handle, owning(['overview', 'agenda']), part]), [])
  assert.match(problems([handle, owning(['overview', 'a', 'b', 'c', 'd']), part])[0], /meeting's meetings page declares 5 tabs/)
  assert.match(problems([handle, owning(['overview']), part])[0], /meeting places a block in the meetings page's tab agenda, which its owner, meeting, does not name \(overview\)/)
})

test("a page's tabs and its extensions' blocks named by their handles are read as their ids", () => {
  const owned = {
    file: 'apps/org/feats/project/client/api/views/index.ts',
    text: `import { page } from '@cella/org-ui'
import { projects, projectsTabs } from '../collections.ts'
const projectPage = page(projects, {
  eyebrow: 'Project',
  tabs: [projectsTabs.overview, projectsTabs.tasks],
  blocks: [{ tab: projectsTabs.tasks, block: Tasks }],
})
`,
  }
  const shared = { file: 'apps/org/feats/project/client/api/collections.ts', text: "export const projects = collection('projects', { title: 'Projects', columns: [] })\n" }
  const extending = (tab) => ({
    file: 'apps/org/grafts/project-task/client/api/views/index.ts',
    text: `import { extend, mounted } from '@cella/org-ui'
import { projects, projectsTabs } from '@cella/org-project/bindings'
export const app = mounted('project-task', [], [extend(projects, { page: { blocks: [{ tab: projectsTabs.${tab}, block: Tasks }] } })])
`,
  })
  assert.deepEqual(problems([shared, owned, extending('tasks')]), [])
  const [p, ...rest] = problems([shared, owned, extending('budget')])
  assert.deepEqual(rest, [])
  assert.match(p, /project-task places a block in the projects page's tab budget, which its owner, project, does not name \(overview, tasks\)/)
})
