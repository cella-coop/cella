// The feat's public write, its reads, and its slice, which the shell
// mounts, made with the analytics port the server hands it at assembly.
import type { Analytics } from '@cella/org-analytics'
import { scoped } from '@cella/org-analytics/api'
import { plural, type FormFields, type Slice } from '@cella/org-db'
import type { Saved } from '../../shared/models/report.ts'
import { save } from './writes.ts'
import { draw, listing, reports } from '../drivers/pg/report.ts'
import { margins } from '../drivers/analytics/margin.ts'
import { contract } from './contract.ts'
import { bodyActions, bodyMount } from './body.ts'
import { bodied } from '../drivers/pg/body.ts'

export { save, saveBody, saving } from './writes.ts'
export { draw, report, reports } from '../drivers/pg/report.ts'
export { against } from '../drivers/pg/replay.ts'
export { chosen, spans, statement } from '../drivers/analytics/statement.ts'
export { margins, threshold, watch } from '../drivers/analytics/margin.ts'
export { federation } from '../drivers/analytics/federation.ts'
export { custom } from '../drivers/analytics/custom.ts'

// A custom report's id from its title: lowercase words joined by hyphens.
export const slug = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

// What the New form's definition says, as JSON; text that is no object
// is refused before the port reads it.
const definition = (text: string): Saved => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('a report\'s definition is JSON')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('a report\'s definition is a JSON object')
  }
  return parsed as Saved
}

// What saving a report reads: its title, which its id is made from, its
// caption, and its definition, as JSON.
const saved = {
  title: { kind: 'text', required: true },
  caption: { kind: 'text' },
  definition: { kind: 'text', required: true },
} as const satisfies FormFields

// Its slice, a function of the shell's analytics port, which the registry
// calls with it: the saved reports, each drawn on its page through the
// port, and saving a member's own.
export function slice(port: Analytics): Slice {
  return {
    name: 'report',
    queries: contract,
    collections: {
      reports: {
        list: listing,
        // Drawn is nested (its id and title are `report.id`/`report.title`,
        // not its own): flattened here so the body's editor, which reads a
        // record's id and title at its own top level, finds them.
        item: async (db, id, query) => {
          const drawn = await draw(scoped(port, db), db, id, query)
          return drawn && { ...drawn, id: drawn.report.id, title: drawn.report.title, ...(await bodied(db, id)) }
        },
        index: async (db) => (await reports(db)).map((r) => ({ id: r.id, title: r.title, sub: r.kind })),
        body: bodyMount,
        actions: {
          ...bodyActions,
          save: plural(
            'report:report:save',
            (form) => {
              const title = String(form.get('title') ?? '').trim()
              return { id: slug(title), title, caption: String(form.get('caption') ?? '').trim(), definition: definition(String(form.get('definition') ?? '')) }
            },
            (items, deps, o) => save(items, deps, port, o),
            saved,
          ),
        },
      },
    },
  }
}
