// The UI core's own controls, driven as a person drives them, for the
// browser scenarios: no control in the org app is the browser's, so
// Playwright's `selectOption`, `inputValue` on a select and a date
// input's `fill` have nothing to act on. A select is a combobox button
// whose list of options opens in the top layer; a date field's calendar
// is a popover of day buttons, and a time field's list a popover of
// times. A file field's own input stays in the form, hidden, so
// `setInputFiles` on it picks a file as the dialog would.

import type { Locator, Page } from 'playwright-core'

// The listbox a select's combobox opens, found by the id it controls.
const listOf = async (select: Locator) => select.page().locator(`[id="${await select.getAttribute('aria-controls')}"]`)

// The options a select offers, each its value and the label it shows.
export async function offered(select: Locator): Promise<{ value: string; label: string }[]> {
  return (await listOf(select)).locator('[role=option]').evaluateAll((os) =>
    os.map((o) => ({ value: (o as HTMLElement).dataset.value ?? '', label: o.querySelector('.text')?.textContent?.trim() ?? '' })),
  )
}

// The value a select holds, as it would post it.
export const chosen = async (select: Locator) => (await select.getAttribute('data-value')) ?? ''

// Chooses an option by its value, or by its label: opens the list from
// the combobox, once every option it reads as it opens is there (a View
// panel's grouping says `:reading` until then), and presses the option,
// which closes it.
export async function choose(select: Locator, choice: string | { label: string }) {
  const list = await listOf(select)
  await select.click()
  await list.waitFor()
  await list.locator('[role=option][data-value=":reading"]').waitFor({ state: 'detached' })
  const value = typeof choice === 'string' ? choice : (await offered(select)).find((o) => o.label === choice.label)?.value
  if (value === undefined) {
    throw new Error(`no option labelled ${JSON.stringify((choice as { label: string }).label)}: ${JSON.stringify(await offered(select))}`)
  }
  await list.locator(`[role=option][data-value="${value.replace(/["\\]/g, '\\$&')}"]`).click()
  await list.waitFor({ state: 'hidden' })
}

// Picks an ISO day from a date field's calendar, `button` its Choose a
// day: opens it and turns its months until the day shows.
export async function pick(button: Locator, day: string) {
  await button.click()
  const calendar = button.page().locator(`[id="${await button.getAttribute('popovertarget')}"]`)
  await calendar.waitFor()
  const want = day.slice(0, 7)
  for (let turns = 0; turns < 600; turns++) {
    const shown = await calendar.locator('[data-day]').evaluateAll((ds) => ds.map((d) => (d as HTMLElement).dataset.day ?? '')[10]?.slice(0, 7) ?? '')
    if (shown === want) {
      break
    }
    await calendar.getByRole('button', { name: shown < want ? 'Next month' : 'Previous month' }).click()
  }
  await calendar.locator(`[data-day="${day}"]`).click()
  await calendar.waitFor({ state: 'hidden' })
}

// What a select shows: its chosen option's label, or its placeholder.
export const said = async (select: Locator) => ((await select.locator('.value').textContent()) ?? '').trim()

// The changes to propose to a circle, in the settings pages' sidebar:
// its section, headed by how many wait.
export const basket = (page: Page, circle: string) =>
  page.getByRole('complementary', { name: 'Changes to propose' }).locator('section', { has: page.getByRole('heading', { name: new RegExp(`to propose to ${circle}$`) }) })

// Opens the one motion proposing a circle's changes to propose, by its
// Review and propose, and hands back its dialog.
export async function review(page: Page, circle: string): Promise<Locator> {
  await basket(page, circle).getByRole('button', { name: 'Review and propose' }).click()
  const dialog = page.getByRole('dialog', { name: `Propose to ${circle}` })
  await dialog.waitFor()
  return dialog
}

// Picks a time from a time field's list, `button` its Choose a time:
// opens it and presses the time, which closes it.
export async function pickTime(button: Locator, time: string) {
  await button.click()
  const list = button.page().locator(`[id="${await button.getAttribute('popovertarget')}"]`)
  await list.waitFor()
  await list.locator(`[role=option][data-value="${time}"]`).click()
  await list.waitFor({ state: 'hidden' })
}

// The filter bar's Filter: a quiet button opening a menu of the fields to
// filter by.
export const filterButton = (page: Page) => page.locator('.bar .adder button.trigger')

// Adds a condition on a field, by its label, through the Filter menu. A
// click before the page hydrates opens nothing, late on a busy box:
// click again if the menu does not open within a couple of seconds,
// bounded, as body's own jump to a dialog does. The retry watches the
// menu itself, never the labelled item: the trigger's native
// `popovertarget` toggles it, so a second click while it is open but
// still "Reading fields" would close it again; once the menu is open
// the item is only ever waited for, through `click`'s own retry, never
// clicked into closing by a stray re-click of the trigger.
export async function addFilter(page: Page, label: string) {
  const item = page.getByRole('menuitem', { name: label, exact: true })
  const button = filterButton(page)
  const menu = page.getByRole('menu', { name: 'Filter by a field' })
  for (let i = 0; i < 10 && !(await menu.isVisible()); i++) {
    await button.click()
    await menu.waitFor({ timeout: 2_000 }).catch(() => {})
  }
  await item.click()
}

// The labels of the fields the Filter menu offers, opened and closed,
// once it has read what it offers; its Search, which heads it, is no
// field.
export async function filterFields(page: Page): Promise<string[]> {
  await filterButton(page).click()
  const menu = page.getByRole('menu', { name: 'Filter by a field' })
  await menu.waitFor()
  await menu.locator('[data-loading]').waitFor({ state: 'detached' })
  const labels = (await menu.locator('[role="menuitem"]:not([data-search])').allTextContents()).map((t) => t.trim())
  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'hidden' })
  return labels
}
