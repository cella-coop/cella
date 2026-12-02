import { atomic, type Kind } from './kinds.ts'
import type { Run } from './edits.ts'

// A document's canonical form as it is read: its shape, and what a page
// reads of it without the Loro document it was made from, which
// `canonical.ts` builds it from.
export type Canon = { v: 1; blocks: Block[] }
export type Block = { type: Kind; runs?: Run[]; children?: Block[] } & Record<string, unknown>

// Whether a body holds nothing anyone wrote: none at all, or only empty
// text blocks, as a new record's lone empty line; a divider or an embed
// is something written.
export function blank(c: Canon | null | undefined): boolean {
  const empty = (bs: Block[]): boolean => bs.every((b) => !atomic.has(b.type) && !(b.runs ?? []).some((r) => r.text.trim()) && empty(b.children ?? []))
  return !c || empty(c.blocks)
}
