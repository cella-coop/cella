import type { Schema } from '@cella/org-db'
import { KEY } from '#lib/server/called.ts'

// A `send`'s argument: the write's address, its name and its fields as
// pairs of texts, as a page without a form posts it, a dropped card's
// move, an agenda's, a document's edit or a settings page's save; or, for
// a plural command, its items, each its fields as pairs and the record
// it is on, and `atomic` where its command leaves it to the caller
// (architecture/record-changes.md, "Plural calls"). A write the page kept as it left
// names the idempotency key it went with, `key`, which its replay names
// again, so the server makes it once.
export type Sent = { at: Record<string, string>; write: string; key?: string } & ({ fields: [string, string][] } | { items: { fields: [string, string][]; id?: string }[]; atomic?: boolean })

const MOST = 1 << 22

const text = (x: unknown) => typeof x === 'string' && x.length <= MOST
const paired = (f: unknown): f is [string, string][] => Array.isArray(f) && f.every((p) => Array.isArray(p) && p.length === 2 && text(p[0]) && text(p[1]))

export const sent: Schema<Sent> = {
  '~standard': {
    version: 1,
    vendor: 'cella',
    validate(value) {
      const v = value as Record<string, unknown> | null
      const at = v?.at as Record<string, unknown> | undefined
      if (!v || typeof v !== 'object' || typeof v.write !== 'string' || !at || typeof at !== 'object' || !Object.values(at).every(text)) {
        return { issues: [{ message: 'a write names its address and its name' }] }
      }
      if ('key' in v && (typeof v.key !== 'string' || !KEY.test(v.key))) {
        return { issues: [{ message: 'a write’s key is 1 to 255 visible ASCII characters', path: ['key'] }] }
      }
      const address = { at: at as Record<string, string>, write: v.write, ...(typeof v.key === 'string' ? { key: v.key } : {}) }
      if ('items' in v) {
        if ('atomic' in v && typeof v.atomic !== 'boolean') {
          return { issues: [{ message: 'atomic is true or false', path: ['atomic'] }] }
        }
        const items = v.items
        if (!Array.isArray(items) || !items.length) {
          return { issues: [{ message: 'items is a list of at least one item', path: ['items'] }] }
        }
        for (const [place, i] of items.entries()) {
          if (!i || typeof i !== 'object' || !paired(i.fields) || ('id' in i && !text(i.id))) {
            return { issues: [{ message: `item ${place} is its fields as pairs of texts and the record it is on, id, a text`, path: ['items', place] }] }
          }
        }
        return { value: { ...address, items: items as { fields: [string, string][]; id?: string }[], ...('atomic' in v ? { atomic: v.atomic as boolean } : {}) } }
      }
      if (!paired(v.fields)) {
        return { issues: [{ message: 'a write’s fields are pairs of texts', path: ['fields'] }] }
      }
      return { value: { ...address, fields: v.fields } }
    },
  },
}
