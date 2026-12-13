// A block's kinds and which of them are atomic, apart from the Loro tree
// that holds them (`blocks.ts`), so a page that only reads a body's
// canonical form (`canon.ts`) imports no Loro.

export const kinds = ['paragraph', 'heading', 'bullet', 'numbered', 'todo', 'quote', 'code', 'divider', 'embed'] as const
export type Kind = (typeof kinds)[number]

// Atomic blocks carry no text in the form: they are selected and moved
// whole. They hold a `LoroText` all the same, so that turning one back
// into a paragraph never races two peers creating the text.
export const atomic: ReadonlySet<Kind> = new Set(['divider', 'embed'])
